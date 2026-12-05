/*
  RC car over Bluetooth Classic. Original ESP32 only (the 30-pin DevKit).
  On an ESP32-S3 or C3 use RcCarBLE or RcCarWiFi.

  Wiring: two DC motors on an L298N or TB6612 style driver. Pins come from rafidespapp_pins.h
  (ESP32 DevKit: left PWM 25, IN1 26, IN2 27; right PWM 32, IN1 33, IN2 23). Change them there
  or in this sketch to match your wiring.

  In the app: Settings > Board = ESP32 DevKit, connection chip, Bluetooth Classic, tap "ESP32-CAR".
  Buttons, joystick and the Drive tuning sheet (acceleration, deceleration) all work.
*/
#include <rafidespapp.h>
#include <rafidespapp_pins.h>
#include <rafidespapp_bluetooth.h>
#include <rafidespapp_motor.h>

RafidEspBluetooth phoneLink("ESP32-CAR");     // the name the phone sees
RafidEspApp app;
RafidEspMotor left, right;

// Called about 50 times a second with the speeds after the acceleration / deceleration ramp.
void drive(int leftPercent, int rightPercent) {
  left.set(leftPercent);                   // -100 .. 100
  right.set(rightPercent);
}

void setup() {
  left.begin(RAFIDESPAPP_PIN_LEFT_PWM, RAFIDESPAPP_PIN_LEFT_IN1, RAFIDESPAPP_PIN_LEFT_IN2);
  right.begin(RAFIDESPAPP_PIN_RIGHT_PWM, RAFIDESPAPP_PIN_RIGHT_IN1, RAFIDESPAPP_PIN_RIGHT_IN2);
  app.onDrive(drive);
  app.begin(phoneLink);
}

void loop() {
  app.update();                            // keep loop() free of long delay() calls
}
