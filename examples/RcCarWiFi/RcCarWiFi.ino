/*
  RC car over Wi-Fi. Works on every ESP32: DevKit, S3 and C3.

  Needs the library "WebSockets" by Markus Sattler (Library Manager).

  The ESP makes its own Wi-Fi network. Join "ESP32-CAR AP" on the phone (password 12345678),
  then in the app open the connection chip, choose Wi-Fi, and connect to 192.168.4.1 port 81.

  Wiring and pins: see rafidespapp_pins.h.
*/
#include <rafidespapp.h>
#include <rafidespapp_pins.h>
#include <rafidespapp_wifi.h>
#include <rafidespapp_motor.h>

RafidEspWiFi phoneLink("ESP32-CAR AP", "12345678");   // password of 8 or more characters
RafidEspApp app;
RafidEspMotor left, right;

void drive(int leftPercent, int rightPercent) {
  left.set(leftPercent);
  right.set(rightPercent);
}

void setup() {
  Serial.begin(115200);                    // the address is printed here
  left.begin(RAFIDESPAPP_PIN_LEFT_PWM, RAFIDESPAPP_PIN_LEFT_IN1, RAFIDESPAPP_PIN_LEFT_IN2);
  right.begin(RAFIDESPAPP_PIN_RIGHT_PWM, RAFIDESPAPP_PIN_RIGHT_IN1, RAFIDESPAPP_PIN_RIGHT_IN2);
  app.onDrive(drive);
  if (!app.begin(phoneLink)) Serial.println("Wi-Fi failed to start");
}

void loop() {
  app.update();
}
