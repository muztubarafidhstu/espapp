/*
  Servo arm: up to 4 joints, servo 1 is the base.

  Needs the library "ESP32Servo" by Kevin Harrington (Library Manager).
  In the app, open the Servo Arm page and set how many servos you have.
*/
#include <ESP32Servo.h>
#include <rafidespapp.h>
#include <rafidespapp_bluetooth.h>

RafidEspBluetooth phoneLink("ESP32-ARM");
RafidEspApp app;

const int SERVO_COUNT = 4;
const int SERVO_PINS[SERVO_COUNT] = {13, 12, 14, 27};      // base, shoulder, elbow, gripper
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
