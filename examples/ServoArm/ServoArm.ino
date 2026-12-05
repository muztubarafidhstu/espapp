/*
  Servo arm: up to 4 joints, servo 1 is the base. Runs on the ESP32 DevKit, S3 and C3.

  Needs the library "ESP32Servo" by Kevin Harrington (Library Manager).
  In the app, open the Servo Arm page and set how many servos you have.
  Link: Bluetooth Classic on the DevKit, BLE on the S3 and C3 (see rafidespapp_auto.h to change it).
*/
#include <ESP32Servo.h>
#include <rafidespapp.h>
#include <rafidespapp_auto.h>

RafidEspAuto phoneLink("ESP32-ARM");
RafidEspApp app;

const int SERVO_COUNT = 4;
const int SERVO_PINS[SERVO_COUNT] = {RAFIDESPAPP_PIN_SERVO1, RAFIDESPAPP_PIN_SERVO2,
                                     RAFIDESPAPP_PIN_SERVO3, RAFIDESPAPP_PIN_SERVO4};   // base, shoulder, elbow, gripper
Servo servos[SERVO_COUNT];

void onServo(int n, int angle) {                           // n starts at 1, angle is 0..180
  if (n >= 1 && n <= SERVO_COUNT) servos[n - 1].write(angle);
}

void setup() {
  for (int i = 0; i < SERVO_COUNT; i++) {
    servos[i].attach(SERVO_PINS[i]);
    servos[i].write(90);                                   // start in the middle
  }
  app.onServo(onServo);
  app.begin(phoneLink);
}

void loop() {
  app.update();
}
