/*
  Everything at once: drive, switches and sliders, servo arm, stepper, dashboard values.
  Copy the parts you need into your own sketch.

  Libraries: RafidEspApp (this one), ESP32Servo. Swap the link line for Wi-Fi or BLE if you like.
*/
#include <ESP32Servo.h>
#include <rafidespapp.h>
#include <rafidespapp_bluetooth.h>             // or rafidespapp_wifi.h / rafidespapp_ble.h
#include <rafidespapp_motor.h>

RafidEspBluetooth phoneLink("ESP32-CAR");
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

  left.begin(25, 26, 27);
  right.begin(14, 12, 13);
  arm[0].attach(23);
  arm[1].attach(22);
  arm[0].write(90);
  arm[1].write(90);

  app.mapSwitch(1, 16);
  app.mapSwitch(2, 17);
  app.stepperBegin(32, 33, 15);              // STEP, DIR, EN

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
    app.sendAnalog(1, analogRead(34) * 100.0f / 4095.0f);
    app.sendDigital(2, digitalRead(35));
  }
}
