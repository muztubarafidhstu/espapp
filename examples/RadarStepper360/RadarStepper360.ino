/*
  Full 360 degree radar: an HC-SR04 sensor on a stepper motor. Runs on the ESP32 DevKit, S3 and C3.

  A hobby servo only turns 180 degrees; a stepper can turn all the way round.
  Use a slip ring, or let the cable wind up and reverse every few turns.

  Wiring: stepper driver STEP, DIR, EN and HC-SR04 TRIG, ECHO (3.3 V level) from rafidespapp_pins.h
  (DevKit: STEP 18, DIR 19, EN 21, TRIG 22, ECHO 34). Open the Radar page in the app.
  Link: Bluetooth Classic on the DevKit, BLE on the S3 and C3 (see rafidespapp_auto.h to change it).
*/
#include <rafidespapp.h>
#include <rafidespapp_auto.h>

RafidEspAuto phoneLink("ESP32-RADAR");
RafidEspApp app;

const int TRIG = RAFIDESPAPP_PIN_RADAR_TRIG, ECHO = RAFIDESPAPP_PIN_RADAR_ECHO;
const int STEP_DEGREES = 5;                  // one reading every 5 degrees

int readCm() {
  digitalWrite(TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH, 25000);
  return us ? (int)(us * 0.0343f / 2) : 0;
}

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  app.stepperBegin(RAFIDESPAPP_PIN_STEP, RAFIDESPAPP_PIN_DIR, RAFIDESPAPP_PIN_EN);
  app.stepperConfig(200, 16, 30, 200);       // gentle: 30 rpm
  app.begin(phoneLink);
}

void loop() {
  app.update();

  // Positions are absolute (k * 5 degrees), so rounding to whole steps never builds up into drift.
  static long k = 0;
  static bool started = false;
  if (!started) {
    started = true;
    app.stepperGoto(++k * STEP_DEGREES);
  } else if (!app.stepperBusy()) {           // arrived: measure, then go to the next angle
    app.sendRadar((int)((k * STEP_DEGREES) % 360), readCm());
    app.stepperGoto(++k * STEP_DEGREES);
  }
}
