/*
  RC car over Bluetooth Classic (original ESP32 only).

  Wiring: two DC motors on an L298N or TB6612 style driver.
    Left motor : PWM pin 25, IN1 pin 26, IN2 pin 27
    Right motor: PWM pin 14, IN1 pin 12, IN2 pin 13
  Change the numbers to match your wiring.

  In the app: open the connection chip, choose Bluetooth, tap "ESP32-CAR".
  Buttons, joystick and the Drive tuning sheet (acceleration, deceleration) all work.
*/
#include <rafidespapp.h>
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
  left.begin(25, 26, 27);                  // PWM, IN1, IN2
  right.begin(14, 12, 13);
  app.onDrive(drive);
  app.begin(phoneLink);
}

void loop() {
  app.update();                            // keep loop() free of long delay() calls
}
