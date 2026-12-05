/*
  RafidEspApp - library for the "ESP Control" phone app.

  The app sends one text line per action (F,60  J,40,-80  V3=1  S2=120  ST,GOTO,90 ...).
  This library reads those lines for you, ramps the drive speed with the app's
  acceleration and deceleration settings, stops everything if the commands stop
  arriving, runs a stepper, and sends values back for the dashboard and radar.

  Minimal sketch:

      #include <rafidespapp.h>
      #include <rafidespapp_bluetooth.h>

      RafidEspBluetooth phoneLink("ESP32-CAR");
      RafidEspApp app;

      void drive(int left, int right) {
        // left and right are -100..100: send them to your motor driver
      }

      void setup() {
        app.onDrive(drive);
        app.begin(phoneLink);
      }
      void loop() { app.update(); }

  Full documentation: README.md
*/
#pragma once
#include <Arduino.h>
#include "rafidespapp_link.h"

#define RAFIDESPAPP_VERSION "1.0.0"

class RafidEspApp {
 public:
  // ---- callbacks (plain functions, no captures) ------------------------------
  typedef void (*DriveCb)(int left, int right);        // -100..100 each, after the ramp
  typedef void (*VirtualCb)(int vpin, int value);      // switch 0/1, slider 0..100
  typedef void (*ServoCb)(int servo, int angle);       // servo 1.., angle 0..180
  typedef void (*LineCb)(const char* line);            // a line this library does not know
  typedef void (*EventCb)(void);

  RafidEspApp();

  // Start the link and the library. Call once in setup(). Returns false if the link failed to start.
  bool begin(RafidEspLink& link);

  // Call as often as you can in loop(). Reads lines, runs the ramp, the stepper and the failsafe.
  // Do not use long delay() calls in loop(): they slow the stepper and delay the stop.
  void update();

  // Feed a line yourself, for testing: app.handleLine("F,60");
  void handleLine(const char* line);

  // ---- what to do when the app sends something ------------------------------
  void onDrive(DriveCb cb)      { driveCb_ = cb; }
  void onVirtual(VirtualCb cb)  { virtCb_ = cb; }
  void onServo(ServoCb cb)      { servoCb_ = cb; }
  void onUnknown(LineCb cb)     { unknownCb_ = cb; }
  void onTimeout(EventCb cb)    { timeoutCb_ = cb; }    // once, when no command arrived for failsafeMs
  void onResume(EventCb cb)     { resumeCb_ = cb; }     // once, when commands start again after a timeout

  // Make virtual pin vpin a switch that drives a GPIO directly (V3=1 -> HIGH). Up to 16.
  bool mapSwitch(int vpin, int gpio, bool activeHigh = true);

  // Last value received for a virtual pin (0 if none yet). Handy for sliders: app.value(12)
  int value(int vpin) const;

  // ---- drive ---------------------------------------------------------------
  void setAccel(int percent);              // 0..100, same scale as the app's Drive tuning (default 60)
  void setDecel(int percent);              // 0..100 (default 50)
  void enableRamp(bool on);                // false: the callback gets the target at once
  void setFailsafeMs(unsigned ms);         // default 600; 0 turns the failsafe off
  void stopDrive();                        // target 0 now (still slows by the decel setting)
  int  driveLeft() const   { return outL_; }   // the values last given to onDrive()
  int  driveRight() const  { return outR_; }
  int  targetLeft() const  { return tgtL_; }   // what the app asked for
  int  targetRight() const { return tgtR_; }
  int  accel() const { return accel_; }
  int  decel() const { return decel_; }
  bool connected() { return link_ ? link_->connected() : false; }   // is a phone connected to the link?
  unsigned long commandAgeMs() const;      // ms since the last command (large if none yet)

  // ---- send values back to the app ------------------------------------------
  void sendAnalog(uint8_t n, float value, uint8_t decimals = 1);   // A<n>=value  (dashboard gauge on A1..A4)
  void sendDigital(uint8_t n, bool value);                         // D<n>=0/1    (gauge on D1..D5)
  void sendRadar(int angleDeg, int distanceCm);                    // RAD,angle,cm (radar page)
  void sendLine(const char* line);                                 // any line, for your own use

  // ---- stepper (built in, no other library needed) ---------------------------
  // The app's Stepper page changes speed, acceleration, steps per revolution,
  // microstep, direction and hold torque by itself (ST,CFG). Call stepperConfig() only
  // to set the starting values.
  void  stepperBegin(int stepPin, int dirPin, int enablePin = -1, bool enableActiveLow = true);
  void  stepperConfig(int stepsPerRev, int microstep, float rpm, float accelRpmPerSec,
                      bool invert = false, bool holdTorque = true);
  void  stepperGoto(float degrees);        // absolute angle
  void  stepperMove(float degrees);        // relative to where it is now; negative = counter-clockwise
  void  stepperRun(float rpm);             // run until stopped; negative = counter-clockwise; 0 = stop
  void  stepperStop();                     // decelerate to a stop
  void  stepperZero();                     // the current position becomes 0 degrees
  void  stepperEnable(bool on);            // false releases the motor and ignores motion commands
  void  stepperPulseUs(unsigned us);       // STEP pulse width, default 4 us
  void  stepperTelemetry(bool on);         // send STP,<deg> to the app (default on)
  float stepperAngle() const;              // current angle in degrees
  bool  stepperBusy() const;               // moving or about to move

 private:
  enum StepMode : uint8_t { ST_IDLE, ST_GOTO, ST_RUN, ST_STOPPING };

  struct Sw   { int16_t vpin; int16_t gpio; bool activeHigh; };
  struct VVal { int16_t pin; int16_t value; };

  struct Stp {
    bool present = false, enabled = true, powered = false, invert = false, hold = true;
    bool dirSet = false, dirLevel = false, telemetry = true;
    int stepPin = -1, dirPin = -1, enPin = -1;
    bool enLow = true;
    int spr = 200, micro = 16;
    float rpm = 40, accel = 150;            // accel in rpm per second
    long pos = 0, target = 0;               // microsteps
    StepMode mode = ST_IDLE;
    float v = 0, frac = 0;                  // steps per second (signed), fractional step carry
    float runDir = 0, runSps = 0;           // continuous run: direction and speed in steps per second
    unsigned long lastUs = 0;
    unsigned pulseUs = 4;
    unsigned long lastSendMs = 0;
    float lastSentDeg = 1e9f;
  };

  void noteCommand();
  void driveButtons(char dir, int power);
  void driveJoystick(int x, int y);
  void virtualCommand(int vpin, int value);
  void stepperCommand(const char* args);
  void driveTick(unsigned long nowMs);
  void checkFailsafe(unsigned long nowMs);
  void stepperUpdate(unsigned long nowUs);
  void stepperSendAngle(unsigned long nowMs);
  void stepperPower(bool on);
  void stepperPulse(int dir, long n);
  float stepsPerRev() const;
  double stepsToDeg(long steps) const;
  long   degToSteps(double deg) const;

  RafidEspLink* link_ = nullptr;
  DriveCb driveCb_ = nullptr;
  VirtualCb virtCb_ = nullptr;
  ServoCb servoCb_ = nullptr;
  LineCb unknownCb_ = nullptr;
  EventCb timeoutCb_ = nullptr, resumeCb_ = nullptr;

  Sw sw_[16];       uint8_t nsw_ = 0;
  VVal vals_[24];   uint8_t nvals_ = 0;

  int accel_ = 60, decel_ = 50;
  bool rampOn_ = true;
  unsigned failsafeMs_ = 600;
  int tgtL_ = 0, tgtR_ = 0, outL_ = 0, outR_ = 0;
  float curL_ = 0, curR_ = 0;
  unsigned long lastTick_ = 0, lastCmd_ = 0;
  bool haveCmd_ = false, timedOut_ = false, hardBrake_ = false;

  Stp st_;
};
