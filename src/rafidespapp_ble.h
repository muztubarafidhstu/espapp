/*
  rafidespapp_ble.h - Bluetooth Low Energy link using the Nordic UART service.

  Works on any ESP32 with BLE (classic, S3, C3, C6) using the BLE library that comes with
  the ESP32 board package (old API on core 2.x/3.x, BLEStream on core 4.x). Every command must end with a newline, because the phone may
  split a long line over several BLE writes.

      RafidEspBLE phoneLink("ESP32-CAR");

  Service  6E400001-B5A3-F393-E0A9-E50E24DCCA9E
  Phone writes to   6E400002-...    ESP notifies on   6E400003-...
*/
#pragma once
#include <Arduino.h>
#include "rafidespapp_link.h"

#define RAFIDESPAPP_NUS_SERVICE "6E400001-B5A3-F393-E0A9-E50E24DCCA9E"
#define RAFIDESPAPP_NUS_RX      "6E400002-B5A3-F393-E0A9-E50E24DCCA9E"
#define RAFIDESPAPP_NUS_TX      "6E400003-B5A3-F393-E0A9-E50E24DCCA9E"

#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 4
// esp32 core 4.x replaced the BLE library. Its BLEStream is a ready Nordic UART
// server with the same service and characteristic UUIDs, so the phone app sees
// no difference.
#include <BLE.h>

class RafidEspBLE : public RafidEspLink {
 public:
  explicit RafidEspBLE(const char* deviceName = "ESP32-CAR") : name_(deviceName) {}

  bool begin() override { return ble_.begin(String(name_)) ? true : false; }

  bool readLine(char* out, size_t max) override {
    char buf[32];
    size_t n = 0;
    while (ble_.available() > 0) {
      int c = ble_.read();
      if (c < 0) break;
      buf[n++] = (char)c;
      if (n == sizeof(buf)) { q_.feed(buf, n); n = 0; }
    }
    if (n) q_.feed(buf, n);
    return q_.pop(out, max);
  }

  void sendLine(const char* line) override {
    if (!ble_.isConnected()) return;
    ble_.write((const uint8_t*)line, strlen(line));
    ble_.write((uint8_t)'\n');
  }

  bool connected() override { return ble_.isConnected(); }

 private:
  const char* name_;
  BLEStream ble_;
  RafidEspLineQueue q_;
};

#else  // esp32 core 2.x and 3.x
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>


class RafidEspBLE : public RafidEspLink, private BLEServerCallbacks, private BLECharacteristicCallbacks {
 public:
  explicit RafidEspBLE(const char* deviceName = "ESP32-CAR") : name_(deviceName) {}

  bool begin() override {
    BLEDevice::init(name_);
    BLEServer* server = BLEDevice::createServer();
    server->setCallbacks(this);
    BLEService* svc = server->createService(RAFIDESPAPP_NUS_SERVICE);
    tx_ = svc->createCharacteristic(RAFIDESPAPP_NUS_TX, BLECharacteristic::PROPERTY_NOTIFY);
    tx_->addDescriptor(new BLE2902());
    BLECharacteristic* rx = svc->createCharacteristic(
        RAFIDESPAPP_NUS_RX, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
    rx->setCallbacks(this);
    svc->start();
    BLEAdvertising* adv = BLEDevice::getAdvertising();
    adv->addServiceUUID(RAFIDESPAPP_NUS_SERVICE);
    adv->setScanResponse(true);
    BLEDevice::startAdvertising();
    return true;
  }

  bool readLine(char* out, size_t max) override { return q_.pop(out, max); }

  void sendLine(const char* line) override {
    if (!tx_ || clients_ == 0) return;
    char buf[48];
    size_t n = strlen(line);
    if (n > sizeof(buf) - 2) n = sizeof(buf) - 2;
    memcpy(buf, line, n);
    buf[n++] = '\n';
    for (size_t i = 0; i < n; i += 20) {                      // 20 bytes fit the default BLE packet
      size_t part = (n - i) < 20 ? (n - i) : 20;
      tx_->setValue((uint8_t*)(buf + i), part);
      tx_->notify();
      if (i + 20 < n) delay(4);
    }
  }

  bool connected() override { return clients_ > 0; }

 private:
  void onConnect(BLEServer*) override { clients_ = 1; }
  void onDisconnect(BLEServer*) override {
    clients_ = 0;
    BLEDevice::startAdvertising();                            // let the phone connect again
  }
  void onWrite(BLECharacteristic* c) override {
    auto v = c->getValue();                                   // std::string or String, depending on the core version
    q_.feed(v.c_str(), v.length());
  }

  const char* name_;
  BLECharacteristic* tx_ = nullptr;
  RafidEspLineQueue q_;
  volatile uint8_t clients_ = 0;
};

#endif  // ESP_ARDUINO_VERSION_MAJOR
