/*
  rafidespapp_auto.h - picks the link for the board you selected, so one sketch runs on all of them.

    ESP32 DevKit (30-pin)  ->  Bluetooth Classic
    ESP32-S3, ESP32-C3     ->  BLE (they have no Bluetooth Classic)

  To use something else, add ONE line before the includes:

      #define RAFIDESPAPP_LINK_BLE      // BLE on any board
      #define RAFIDESPAPP_LINK_WIFI     // Wi-Fi on any board (needs the "WebSockets" library)

  Then in your sketch:   RafidEspAuto phoneLink("ESP32-CAR");
  For Wi-Fi the second argument is the network password (8+ characters), default "12345678".
*/
#pragma once
#include "rafidespapp_pins.h"

#if defined(RAFIDESPAPP_LINK_WIFI)
#include "rafidespapp_wifi.h"
#define RAFIDESPAPP_LINK_NAME "Wi-Fi"
class RafidEspAuto : public RafidEspWiFi {
 public:
  explicit RafidEspAuto(const char* name = "ESP32-CAR", const char* password = "12345678")
      : RafidEspWiFi(name, password) {}
};
#elif defined(RAFIDESPAPP_LINK_BLE) || !RAFIDESPAPP_HAS_CLASSIC
#include "rafidespapp_ble.h"
#define RAFIDESPAPP_LINK_NAME "BLE"
class RafidEspAuto : public RafidEspBLE {
 public:
  explicit RafidEspAuto(const char* name = "ESP32-CAR") : RafidEspBLE(name) {}
};
#else
#include "rafidespapp_bluetooth.h"
#define RAFIDESPAPP_LINK_NAME "Bluetooth Classic"
class RafidEspAuto : public RafidEspBluetooth {
 public:
  explicit RafidEspAuto(const char* name = "ESP32-CAR") : RafidEspBluetooth(name) {}
};
#endif
