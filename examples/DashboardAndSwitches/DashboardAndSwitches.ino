/*
  Live dashboard, switches and sliders. Runs on the ESP32 DevKit, S3 and C3.

  Link: Bluetooth Classic on the DevKit, BLE on the S3 and C3 (see rafidespapp_auto.h to change it).

  Control Switch page: add a switch on virtual pin 1, 2 or 3 and it turns the matching GPIO on and off.
  Add a slider on virtual pin 12 and its value (0..100) is printed on Serial.
  Dashboard page: set one gauge to A1 (name it, set min 0 and max 100) and one to D2.
  The ESP sends the values twice a second.
*/
#include <rafidespapp.h>
#include <rafidespapp_auto.h>

RafidEspAuto phoneLink("ESP32-CAR");
RafidEspApp app;
RafidEspEvery every500ms(500);

const int BUTTON_PIN = RAFIDESPAPP_PIN_BUTTON;   // shows up as digital pin D2 on the dashboard
const int SENSOR_PIN = RAFIDESPAPP_PIN_SENSOR;   // analog sensor, shows up as A1

// Called for every switch and slider message, after any mapSwitch() has been applied.
void onVirtual(int vpin, int value) {
  if (vpin == 12) {
    Serial.print("slider 12 = ");
    Serial.println(value);                   // 0..100: use it for a PWM output, a setpoint, ...
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);

  app.mapSwitch(1, RAFIDESPAPP_PIN_SWITCH1);         // virtual pin 1 -> that GPIO (HIGH = on)
  app.mapSwitch(2, RAFIDESPAPP_PIN_SWITCH2);
  app.mapSwitch(3, RAFIDESPAPP_PIN_SWITCH3, false);  // active low relay board: on = LOW
  app.onVirtual(onVirtual);
  app.begin(phoneLink);
}

void loop() {
  app.update();

  if (every500ms.ready()) {
    app.sendAnalog(1, analogRead(SENSOR_PIN) * 100.0f / 4095.0f);   // A1=45.2
    app.sendDigital(2, digitalRead(BUTTON_PIN) == LOW);             // D2=1 while pressed
  }
}
