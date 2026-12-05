/*
  rafidespapp_bluetooth.h - Bluetooth Classic (serial port) link.

  Works on the original ESP32 only (WROOM / WROVER). The S3, C3 and C6 chips have no
  Bluetooth Classic: use rafidespapp_wifi.h or rafidespapp_ble.h there.

      RafidEspBluetooth phoneLink("ESP32-CAR");     // the name the app shows in its device list
*/
#pragma once
#if defined(CONFIG_IDF_TARGET_ESP32S3) || defined(CONFIG_IDF_TARGET_ESP32C3) || defined(CONFIG_IDF_TARGET_ESP32C6) || \
    defined(CONFIG_IDF_TARGET_ESP32H2) || defined(CONFIG_IDF_TARGET_ESP32S2) || defined(CONFIG_IDF_TARGET_ESP32P4)
#error "Bluetooth Classic exists only on the original ESP32 (30-pin DevKit). On this board include rafidespapp_ble.h or rafidespapp_wifi.h, or rafidespapp_auto.h to pick the right one."
#endif
#include <BluetoothSerial.h>
#include "rafidespapp_link.h"

class RafidEspBluetooth : public RafidEspLink {
 public:
  explicit RafidEspBluetooth(const char* deviceName = "ESP32-CAR") : name_(deviceName) {}

  bool begin() override { return bt_.begin(name_) ? true : false; }   // core 3.x returns BTStatus

  bool readLine(char* out, size_t max) override {
    int guard = 128;                                          // bytes per call
    while (guard-- > 0 && bt_.available()) q_.feedChar((char)bt_.read());
    return q_.pop(out, max);
  }

  void sendLine(const char* line) override {
    if (!bt_.hasClient()) return;
    bt_.print(line);
    bt_.print('\n');
  }

  bool connected() override { return bt_.hasClient(); }

  BluetoothSerial& serial() { return bt_; }                   // advanced: pairing PIN, etc.

 private:
  BluetoothSerial bt_;
  RafidEspLineQueue q_;
  const char* name_;
};
