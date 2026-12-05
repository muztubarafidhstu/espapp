/*
  Stepper motor from the app's Stepper page. No extra stepper library needed.

  Wiring: A4988, DRV8825 or TB6600 style driver.
    STEP -> GPIO 26,  DIR -> GPIO 27,  EN -> GPIO 14 (optional, active low)
  Set the microstep pins (MS1..MS3) on the driver and use the same value in the app.

  The Stepper page can jog, move by degrees, go to an angle, zero the position and change
  speed, acceleration, steps per revolution, microstep, direction and hold torque.
  The app also shows the live angle, sent back by this library as STP,<degrees>.
*/
#include <rafidespapp.h>
#include <rafidespapp_bluetooth.h>

RafidEspBluetooth phoneLink("ESP32-STEPPER");
RafidEspApp app;
RafidEspEvery every1s(1000);

void setup() {
  Serial.begin(115200);
  app.stepperBegin(26, 27, 14);              // STEP, DIR, EN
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
