#pragma once
#include "Arduino.h"
#include <vector>
// stand-in written from memory of the ESP32 BLE API (std::string getValue, as in board package 2.x)
class BLEServer;
class BLECharacteristic;
class BLEServerCallbacks { public: virtual ~BLEServerCallbacks() {} virtual void onConnect(BLEServer*) {} virtual void onDisconnect(BLEServer*) {} };
class BLECharacteristicCallbacks { public: virtual ~BLECharacteristicCallbacks() {} virtual void onWrite(BLECharacteristic*) {} };
class BLEDescriptor { public: virtual ~BLEDescriptor() {} };
class BLE2902 : public BLEDescriptor {};
class BLECharacteristic {
 public:
  static const uint32_t PROPERTY_WRITE = 1, PROPERTY_WRITE_NR = 2, PROPERTY_NOTIFY = 4;
  std::string value; std::vector<std::string> notified; BLECharacteristicCallbacks* cbs = nullptr;
  void addDescriptor(BLEDescriptor* d) { delete d; }   // the real library takes ownership
  void setCallbacks(BLECharacteristicCallbacks* c) { cbs = c; }
  void setValue(uint8_t* d, size_t n) { value.assign((char*)d, n); }
  std::string getValue() { return value; }
  void notify() { notified.push_back(value); }
};
class BLEService { public: std::vector<BLECharacteristic*> ch; BLECharacteristic* createCharacteristic(const char*, uint32_t) { ch.push_back(new BLECharacteristic()); return ch.back(); } void start() {} };
class BLEServer { public: BLEServerCallbacks* cbs = nullptr; BLEService* svc = new BLEService(); void setCallbacks(BLEServerCallbacks* c) { cbs = c; } BLEService* createService(const char*) { return svc; } };
class BLEAdvertising { public: void addServiceUUID(const char*) {} void setScanResponse(bool) {} };
class BLEDevice {
 public:
  static BLEServer* server; static int adverts;
  static void init(const char*) {}
  static BLEServer* createServer() { server = new BLEServer(); return server; }
  static BLEAdvertising* getAdvertising() { static BLEAdvertising a; return &a; }
  static void startAdvertising() { adverts++; }
};
