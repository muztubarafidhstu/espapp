/*
  rafidespapp_link.h - the transport interface used by RafidEspApp.

  A "link" moves text lines between the phone and the ESP. RafidEspApp only
  needs three things from it: start, give me the next received line, send a line.
  Ready-made links: rafidespapp_bluetooth.h, rafidespapp_wifi.h, rafidespapp_ble.h,
  and RafidEspStreamLink below for anything that is an Arduino Stream
  (HC-05 on Serial2, USB serial, a WiFiClient, ...).
*/
#pragma once
#include <Arduino.h>
#include <string.h>

// Collects characters into complete lines. One producer (a callback or the
// reader) and one consumer (RafidEspApp::update) may use it at the same time.
class RafidEspLineQueue {
 public:
  static const uint8_t SLOTS = 16;   // lines waiting to be read
  static const uint8_t LEN = 64;     // longest line, including the end mark

  // Add received characters. A newline (LF, CR or CR+LF) ends a line.
  void feed(const char* data, size_t n) {
    for (size_t i = 0; i < n; i++) feedChar(data[i]);
  }

  void feedChar(char c) {
    if (c == '\n' || c == '\r') { endLine(); return; }
    if (overflow_) return;
    if (len_ < LEN - 1) cur_[len_++] = c; else overflow_ = true;   // too long: drop the whole line
  }

  // Call at the end of a WebSocket or BLE message, which is one line even
  // without a newline.
  void endLine() {
    if (!overflow_ && len_ > 0) {
      uint8_t next = (uint8_t)((head_ + 1) % SLOTS);
      if (next != tail_) {                       // queue full: the new line is dropped
        memcpy(slot_[head_], cur_, len_);
        slot_[head_][len_] = 0;
        __sync_synchronize();                    // finish writing the line before publishing it
        head_ = next;
      }
    }
    len_ = 0;
    overflow_ = false;
  }

  // Take the oldest complete line. Returns false when there is none.
  bool pop(char* out, size_t max) {
    if (tail_ == head_) return false;
    strncpy(out, slot_[tail_], max - 1);
    out[max - 1] = 0;
    __sync_synchronize();
    tail_ = (uint8_t)((tail_ + 1) % SLOTS);
    return true;
  }

 private:
  char slot_[SLOTS][LEN];
  char cur_[LEN];
  volatile uint8_t head_ = 0, tail_ = 0;
  uint8_t len_ = 0;
  bool overflow_ = false;
};

class RafidEspLink {
 public:
  virtual ~RafidEspLink() {}
  virtual bool begin() = 0;                                   // start the radio, server or port
  virtual bool readLine(char* out, size_t max) = 0;           // true when a full line was copied to out
  virtual void sendLine(const char* line) = 0;                // send one line; the link adds the newline
  virtual bool connected() { return true; }                   // is a phone connected right now?
};

// Link over any Arduino Stream.
class RafidEspStreamLink : public RafidEspLink {
 public:
  explicit RafidEspStreamLink(Stream& stream) : s_(stream) {}
  bool begin() override { return true; }                      // start the Stream yourself, e.g. Serial2.begin(9600)
  bool readLine(char* out, size_t max) override {
    int guard = 128;                                          // bytes read per call, so a flood cannot block the loop
    while (guard-- > 0 && s_.available()) q_.feedChar((char)s_.read());
    return q_.pop(out, max);
  }
  void sendLine(const char* line) override { s_.print(line); s_.print('\n'); }
 private:
  Stream& s_;
  RafidEspLineQueue q_;
};

// Small helper: if (every.ready()) { ... } runs the block once per period.
class RafidEspEvery {
 public:
  explicit RafidEspEvery(uint32_t periodMs) : period_(periodMs), last_(0), first_(true) {}
  bool ready() {
    uint32_t now = millis();
    if (first_ || (uint32_t)(now - last_) >= period_) { first_ = false; last_ = now; return true; }
    return false;
  }
 private:
  uint32_t period_, last_;
  bool first_;
};
