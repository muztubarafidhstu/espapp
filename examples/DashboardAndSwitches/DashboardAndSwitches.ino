/*
  Live dashboard, switches and sliders.

  Control Switch page: add a switch on virtual pin 1, 2 or 3 and it turns the matching GPIO on and off.
  Add a slider on virtual pin 12 and its value (0..100) is printed on Serial.
  Dashboard page: set one gauge to A1 (name it, set min 0 and max 100) and one to D2.
  The ESP sends the values twice a second.
*/
#include <rafidespapp.h>
#include <rafidespapp_bluetooth.h>             // or rafidespapp_wifi.h / rafidespapp_ble.h

RafidEspBluetooth phoneLink("ESP32-CAR");
RafidEspApp app;
RafidEspEvery every500ms(500);

const int BUTTON_PIN = 33;                   // shows up as digital pin D2 on the dashboard
const int SENSOR_PIN = 34;                   // analog sensor, shows up as A1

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

  app.mapSwitch(1, 16);                      // virtual pin 1 -> GPIO 16 (HIGH = on)
  app.mapSwitch(2, 17);
  app.mapSwitch(3, 18, false);               // active low relay board: on = LOW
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
