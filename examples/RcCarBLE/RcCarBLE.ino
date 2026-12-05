/*
  RC car over Bluetooth Low Energy. Works on every ESP32 with BLE: DevKit, S3 and C3.

  In the app: Settings > Board = your board, connection chip, BLE, tap "ESP32-CAR".
  Wiring and pins: see rafidespapp_pins.h (the app shows the same table in Settings > Board).
*/
#include <rafidespapp.h>
#include <rafidespapp_pins.h>
#include <rafidespapp_ble.h>
#include <rafidespapp_motor.h>

RafidEspBLE phoneLink("ESP32-CAR");
RafidEspApp app;
RafidEspMotor left, right;

void drive(int leftPercent, int rightPercent) {
  left.set(leftPercent);
  right.set(rightPercent);
}

void setup() {
  left.begin(RAFIDESPAPP_PIN_LEFT_PWM, RAFIDESPAPP_PIN_LEFT_IN1, RAFIDESPAPP_PIN_LEFT_IN2);
  right.begin(RAFIDESPAPP_PIN_RIGHT_PWM, RAFIDESPAPP_PIN_RIGHT_IN1, RAFIDESPAPP_PIN_RIGHT_IN2);
  app.onDrive(drive);
  app.begin(phoneLink);
}

void loop() {
  app.update();
}
