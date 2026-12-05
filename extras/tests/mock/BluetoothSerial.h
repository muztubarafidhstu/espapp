#pragma once
#include "Arduino.h"
// stand-in written from memory of the ESP32 BluetoothSerial API (begin, available, read, print, hasClient)
class BluetoothSerial;
inline BluetoothSerial*& lastBt() { static BluetoothSerial* p = nullptr; return p; }
class BluetoothSerial : public Stream {
 public:
  BluetoothSerial() { lastBt() = this; }
  std::string rx, tx; bool client = false; bool started = false;
  bool begin(const char*) { started = true; return true; }
  bool hasClient() { return client; }
  size_t write(uint8_t c) override { tx.push_back((char)c); return 1; }
  int available() override { return (int)rx.size(); }
  int read() override { if (rx.empty()) return -1; int c = (unsigned char)rx[0]; rx.erase(0, 1); return c; }
  int peek() override { return rx.empty() ? -1 : (unsigned char)rx[0]; }
};
