#pragma once
#include <stdint.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>
#include <math.h>
#include <stdlib.h>
#include <string>
#include <unistd.h>                              // like the real core: declares int link(const char*, const char*),
                                                 // so a sketch object named "link" fails here too
#define HIGH 1
#define LOW 0
#define OUTPUT 1
#define INPUT 0
#define INPUT_PULLUP 2
extern unsigned long g_us;                       // simulated time in microseconds
extern int g_pin[64];                            // last level written to each pin
extern int g_mode[64];
extern void (*g_pinHook)(int pin, int level);    // called on every digitalWrite
unsigned long micros();
unsigned long millis();
void delay(unsigned long ms);
void delayMicroseconds(unsigned int us);
void pinMode(int pin, int mode);
void digitalWrite(int pin, int level);
int digitalRead(int pin);
class IPAddress { public: uint8_t b[4] = {192,168,4,1}; };
class Print {
 public:
  virtual ~Print() {}
  virtual size_t write(uint8_t c) = 0;
  size_t print(const char* s) { size_t n = 0; while (*s) n += write((uint8_t)*s++); return n; }
  size_t print(char c) { return write((uint8_t)c); }
  size_t print(int v) { char b[16]; snprintf(b, sizeof b, "%d", v); return print(b); }
  size_t print(const IPAddress&) { return print("192.168.4.1"); }
  size_t println(const char* s) { size_t n = print(s); n += write('\n'); return n; }
  size_t println(int v) { size_t n = print(v); n += write('\n'); return n; }
};
class Stream : public Print {
 public:
  virtual int available() = 0;
  virtual int read() = 0;
  virtual int peek() = 0;
};
struct SerialMock : public Stream {
  std::string out, in;
  size_t write(uint8_t c) override { out.push_back((char)c); return 1; }
  int available() override { return (int)in.size(); }
  int read() override { if (in.empty()) return -1; int c = (unsigned char)in[0]; in.erase(0, 1); return c; }
  int peek() override { return in.empty() ? -1 : (unsigned char)in[0]; }
  void begin(unsigned long) {}
};
extern SerialMock Serial;
extern int g_servoAngle[64];                         // servo angle by pin (ESP32Servo stand-in)
int analogRead(int pin);
long pulseIn(int pin, int level, unsigned long timeoutUs);
extern int g_duty[64];                           // PWM duty last written, by pin
void analogWrite(int pin, int duty);
#if defined(ARDUINO_ARCH_ESP32)
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
bool ledcAttach(uint8_t pin, uint32_t freq, uint8_t res);
bool ledcWrite(uint8_t pin, uint32_t duty);
#else
uint32_t ledcSetup(uint8_t ch, uint32_t freq, uint8_t res);
void ledcAttachPin(uint8_t pin, uint8_t ch);
void ledcWrite(uint8_t ch, uint32_t duty);
#endif
#endif
