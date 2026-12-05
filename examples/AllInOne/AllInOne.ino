/*
  Everything at once: drive, switches and sliders, servo arm, stepper, dashboard values.
  Copy the parts you need into your own sketch.

  Runs on the ESP32 DevKit and the ESP32-S3. The ESP32-C3 has too few free pins for all of it:
  use one of the single-feature examples there.

  Libraries: RafidEspApp (this one), ESP32Servo.
  Link: Bluetooth Classic on the DevKit, BLE on the S3 (see rafidespapp_auto.h to change it).
*/
#include <ESP32Servo.h>
#include <rafidespapp.h>
#include <rafidespapp_auto.h>
#include <rafidespapp_motor.h>

#if defined(CONFIG_IDF_TARGET_ESP32C3)
#error "AllInOne needs more pins than the ESP32-C3 has. Use RcCarBLE, ServoArm, StepperControl or another single-feature example."
#endif

RafidEspAuto phoneLink("ESP32-CAR");
RafidEspApp app;
RafidEspMotor left, right;
Servo arm[2];
RafidEspEvery every500ms(500);

void drive(int l, int r) { left.set(l); right.set(r); }

void onServo(int n, int angle) {
  if (n >= 1 && n <= 2) arm[n - 1].write(angle);
}

void onVirtual(int vpin, int value) {
  if (vpin == 12) Serial.println(value);     // a slider; switches mapped below are handled for you
}

void onTimeout() {
  Serial.println("no commands for 600 ms: stopped");    // normal after you let go of the controls
}

void setup() {
  Serial.begin(115200);

  left.begin(RAFIDESPAPP_PIN_LEFT_PWM, RAFIDESPAPP_PIN_LEFT_IN1, RAFIDESPAPP_PIN_LEFT_IN2);
  right.begin(RAFIDESPAPP_PIN_RIGHT_PWM, RAFIDESPAPP_PIN_RIGHT_IN1, RAFIDESPAPP_PIN_RIGHT_IN2);
  arm[0].attach(RAFIDESPAPP_PIN_SERVO1);
  arm[1].attach(RAFIDESPAPP_PIN_SERVO2);
  arm[0].write(90);
  arm[1].write(90);

  app.mapSwitch(1, RAFIDESPAPP_PIN_SWITCH1);
  app.mapSwitch(2, RAFIDESPAPP_PIN_SWITCH2);
  app.stepperBegin(RAFIDESPAPP_PIN_STEP, RAFIDESPAPP_PIN_DIR, RAFIDESPAPP_PIN_EN);

  app.onDrive(drive);
  app.onServo(onServo);
  app.onVirtual(onVirtual);
  app.onTimeout(onTimeout);
  app.setAccel(60);                          // starting values; the app's Drive tuning sheet changes them
  app.setDecel(50);

  app.begin(phoneLink);
}

void loop() {
  app.update();

  if (every500ms.ready()) {
    app.sendAnalog(1, analogRead(RAFIDESPAPP_PIN_SENSOR) * 100.0f / 4095.0f);
    app.sendDigital(2, digitalRead(RAFIDESPAPP_PIN_BUTTON));
  }
}
