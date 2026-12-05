/*
  Radar sweep with an HC-SR04 ultrasonic sensor on a hobby servo (0..180 degrees).

  Wiring: servo on GPIO 13, HC-SR04 TRIG on GPIO 12, ECHO on GPIO 33 (use a voltage divider
  or a 3.3 V sensor on ECHO: the ESP32 pins are not 5 V tolerant).
  Needs the library "ESP32Servo". Open the Radar page in the app.
*/
#include <ESP32Servo.h>
#include <rafidespapp.h>
#include <rafidespapp_bluetooth.h>

RafidEspBluetooth phoneLink("ESP32-RADAR");
RafidEspApp app;
RafidEspEvery everyStep(40);               // one reading every 40 ms
Servo servo;

const int TRIG = 12, ECHO = 33, SERVO_PIN = 13;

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
