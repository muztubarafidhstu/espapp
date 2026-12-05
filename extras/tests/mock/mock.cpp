#include "Arduino.h"
unsigned long g_us = 1000000;
int g_pin[64]; int g_mode[64];
void (*g_pinHook)(int, int) = nullptr;
unsigned long micros() { return g_us; }
unsigned long millis() { return g_us / 1000; }
void delay(unsigned long ms) { g_us += ms * 1000; }
void delayMicroseconds(unsigned int us) { g_us += us; }
void pinMode(int pin, int mode) { g_mode[pin] = mode; }
void digitalWrite(int pin, int level) { g_pin[pin] = level; if (g_pinHook) g_pinHook(pin, level); }
int digitalRead(int pin) { return g_pin[pin]; }
SerialMock Serial;

int g_duty[64]; __attribute__((unused)) static int g_chanPin[16];
void analogWrite(int pin, int duty) { g_duty[pin] = duty; }
#if defined(ARDUINO_ARCH_ESP32)
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
bool ledcAttach(uint8_t, uint32_t, uint8_t) { return true; }
bool ledcWrite(uint8_t pin, uint32_t duty) { g_duty[pin] = (int)duty; return true; }
#else
uint32_t ledcSetup(uint8_t, uint32_t f, uint8_t) { return f; }
void ledcAttachPin(uint8_t pin, uint8_t ch) { g_chanPin[ch] = pin; }
void ledcWrite(uint8_t ch, uint32_t duty) { g_duty[g_chanPin[ch]] = (int)duty; }
#endif
#endif

int g_servoAngle[64];
int analogRead(int) { return 2048; }
long pulseIn(int, int, unsigned long) { delayMicroseconds(1000); return 1000; }   // 1000 us = about 17 cm
