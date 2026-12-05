/*
  rafidespapp_motor.h - one DC motor on an H-bridge, set with -100..100.

      RafidEspMotor left, right;
      left.begin(25, 26, 27);          // PWM pin, IN1, IN2   (L298N, TB6612, ...)
      right.beginPwmDir(14, 12);       // PWM pin, DIR pin    (drivers with one direction pin)
      left.set(60);                    // 60 percent forward;  -60 = backward;  0 = stop

  On the ESP32 it uses LEDC PWM and works with board package 2.x and 3.x.
  On other boards it uses analogWrite().
*/
#pragma once
#include <Arduino.h>

class RafidEspMotor {
 public:
  // PWM pin sets the speed, IN1 and IN2 set the direction.
  void begin(int pwmPin, int in1Pin, int in2Pin, bool reverse = false, uint32_t freqHz = 20000) {
    pwm_ = pwmPin; in1_ = in1Pin; in2_ = in2Pin; reverse_ = reverse; twoPin_ = true;
    pinMode(in1_, OUTPUT);
    pinMode(in2_, OUTPUT);
    attach(freqHz);
    set(0);
  }

  // PWM pin sets the speed, DIR pin sets the direction.
  void beginPwmDir(int pwmPin, int dirPin, bool reverse = false, uint32_t freqHz = 20000) {
    pwm_ = pwmPin; in1_ = dirPin; in2_ = -1; reverse_ = reverse; twoPin_ = false;
    pinMode(in1_, OUTPUT);
    attach(freqHz);
    set(0);
  }

  void set(int percent) {
    if (percent > 100) percent = 100;
    if (percent < -100) percent = -100;
    if (reverse_) percent = -percent;
    uint8_t duty = (uint8_t)((percent < 0 ? -percent : percent) * 255 / 100);
    if (twoPin_) {
      digitalWrite(in1_, percent > 0 ? HIGH : LOW);
      digitalWrite(in2_, percent < 0 ? HIGH : LOW);
    } else {
      digitalWrite(in1_, percent >= 0 ? HIGH : LOW);
    }
    write(duty);
  }

  void stop() { set(0); }

 private:
#if defined(ARDUINO_ARCH_ESP32)
  #if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  void attach(uint32_t freq) { ledcAttach(pwm_, freq, 8); }
  void write(uint8_t duty) { ledcWrite(pwm_, duty); }
  #else
  static uint8_t nextChannel() { static uint8_t n = 0; return n++; }
  void attach(uint32_t freq) {
    ch_ = nextChannel();
    ledcSetup(ch_, freq, 8);
    ledcAttachPin(pwm_, ch_);
  }
  void write(uint8_t duty) { ledcWrite(ch_, duty); }
  uint8_t ch_ = 0;
  #endif
#else
  void attach(uint32_t) { pinMode(pwm_, OUTPUT); }
  void write(uint8_t duty) { analogWrite(pwm_, duty); }
#endif

  int pwm_ = -1, in1_ = -1, in2_ = -1;
  bool reverse_ = false, twoPin_ = true;
};
