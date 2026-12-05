/*
  Radar sweep with an HC-SR04 ultrasonic sensor on a hobby servo (0..180 degrees).
  Runs on the ESP32 DevKit, S3 and C3.

  Wiring: servo on SERVO1, HC-SR04 TRIG and ECHO from rafidespapp_pins.h
  (DevKit: servo 13, TRIG 22, ECHO 34). Put a voltage divider on ECHO or use a 3.3 V sensor:
  the ESP32 pins are not 5 V tolerant.
  Needs the library "ESP32Servo". Open the Radar page in the app.
  Link: Bluetooth Classic on the DevKit, BLE on the S3 and C3 (see rafidespapp_auto.h to change it).
*/
#include <ESP32Servo.h>
#include <rafidespapp.h>
#include <rafidespapp_auto.h>

RafidEspAuto phoneLink("ESP32-RADAR");
RafidEspApp app;
RafidEspEvery everyStep(40);               // one reading every 40 ms
Servo servo;

const int TRIG = RAFIDESPAPP_PIN_RADAR_TRIG, ECHO = RAFIDESPAPP_PIN_RADAR_ECHO, SERVO_PIN = RAFIDESPAPP_PIN_SERVO1;

int readCm() {
  digitalWrite(TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH, 25000);      // 25 ms timeout, about 4 m
  return us ? (int)(us * 0.0343f / 2) : 0;   // 0 means nothing seen
}

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  servo.attach(SERVO_PIN);
  app.begin(phoneLink);
}

void loop() {
  app.update();

  static int angle = 0, dir = 2;
  if (everyStep.ready()) {
    servo.write(angle);
    app.sendRadar(angle, readCm());
    angle += dir;
    if (angle >= 180 || angle <= 0) dir = -dir;
  }
}
