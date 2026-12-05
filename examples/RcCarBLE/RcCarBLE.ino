/*
  RC car over Bluetooth Low Energy. Works on every ESP32 with BLE (S3, C3, C6 included).

  In the app: connection chip, choose Bluetooth (BLE), tap "ESP32-CAR".
  Wiring is the same as the Bluetooth Classic example.
*/
#include <rafidespapp.h>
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
  left.begin(25, 26, 27);
  right.begin(14, 12, 13);
  app.onDrive(drive);
  app.begin(phoneLink);
}

void loop() {
  app.update();
}
