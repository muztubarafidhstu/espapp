/*
  Stepper motor from the app's Stepper page. No extra stepper library needed.
  Runs on the ESP32 DevKit, S3 and C3.

  Wiring: A4988, DRV8825 or TB6600 style driver. Pins come from rafidespapp_pins.h
  (ESP32 DevKit: STEP 18, DIR 19, EN 21; the C3 has no EN pin, tie EN low or leave it).
  Set the microstep pins (MS1..MS3) on the driver and use the same value in the app.
  Link: Bluetooth Classic on the DevKit, BLE on the S3 and C3 (see rafidespapp_auto.h to change it).

  The Stepper page can jog, move by degrees, go to an angle, zero the position and change
  speed, acceleration, steps per revolution, microstep, direction and hold torque.
  The app also shows the live angle, sent back by this library as STP,<degrees>.
*/
#include <rafidespapp.h>
#include <rafidespapp_auto.h>

RafidEspAuto phoneLink("ESP32-STEPPER");
RafidEspApp app;
RafidEspEvery every1s(1000);

void setup() {
  Serial.begin(115200);
  app.stepperBegin(RAFIDESPAPP_PIN_STEP, RAFIDESPAPP_PIN_DIR, RAFIDESPAPP_PIN_EN);   // STEP, DIR, EN
  app.stepperConfig(200, 16, 60, 300);       // 200 steps/rev motor, 1/16 microstep, 60 rpm, 300 rpm per second
  app.begin(phoneLink);
}

void loop() {
  app.update();                              // must run often: it makes the step pulses

  if (every1s.ready()) {
    Serial.print("angle ");
    Serial.println((int)app.stepperAngle());
  }
}
