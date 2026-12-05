#pragma once
#include "Arduino.h"
// stand-in for the ESP32Servo library: remembers the last angle written to each pin
class Servo {
 public:
  int pin_ = -1;
  void attach(int pin) { pin_ = pin; }
  void write(int angle) { if (pin_ >= 0) g_servoAngle[pin_] = angle; }
};
