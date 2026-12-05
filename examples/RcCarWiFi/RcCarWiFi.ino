/*
  RC car over Wi-Fi. Works on every ESP32 (S3, C3, C6 included).

  Needs the library "WebSockets" by Markus Sattler (Library Manager).

  The ESP makes its own Wi-Fi network. Join "ESP32-CAR AP" on the phone (password 12345678),
  then in the app open the connection chip, choose Wi-Fi, and connect to ws://192.168.4.1:81

  Wiring is the same as the Bluetooth example.
*/
#include <rafidespapp.h>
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
  left.begin(25, 26, 27);
  right.begin(14, 12, 13);
  app.onDrive(drive);
  if (!app.begin(phoneLink)) Serial.println("Wi-Fi failed to start");
}

void loop() {
  app.update();
}
