// Host tests for the transport adapters, using stand-ins for the ESP32 libraries.
#include <functional>
#include <vector>
#include <string>
#include "Arduino.h"
#include "rafidespapp.h"
#include "rafidespapp_bluetooth.h"
#include "rafidespapp_ble.h"
#define private public            // tests only: reach the WebSocket server inside the adapter
#include "rafidespapp_wifi.h"
#undef private

static int g_fails = 0, g_checks = 0;
#define CHECK(c) do { g_checks++; if (!(c)) { g_fails++; printf("FAIL line %d: %s\n", __LINE__, #c); } } while (0)

static void testBluetooth() {
  RafidEspBluetooth bt("ESP32-CAR"); char b[64];
  CHECK(bt.begin()); CHECK(bt.serial().started);
  bt.serial().rx = "F,60\nJ,1";
  CHECK(bt.readLine(b, sizeof b) && !strcmp(b, "F,60")); CHECK(!bt.readLine(b, sizeof b));
  bt.serial().rx = "0,5\r\n"; CHECK(bt.readLine(b, sizeof b) && !strcmp(b, "J,10,5"));
  CHECK(!bt.connected()); bt.sendLine("A1=1.0"); CHECK(bt.serial().tx.empty());      // nobody connected: nothing sent
  bt.serial().client = true; CHECK(bt.connected()); bt.sendLine("A1=1.0"); CHECK(bt.serial().tx == "A1=1.0\n");

  RafidEspApp app; RafidEspBluetooth link("X"); CHECK(app.begin(link));
  link.serial().rx = "F,45\nV7=1\n"; g_us += 30000; app.update();
  CHECK(app.targetLeft() == 45 && app.value(7) == 1);
  app.sendRadar(10, 20); CHECK(link.serial().tx.empty());                            // still no client
}

static void testWebSocket() {
  char b[64];
  { RafidEspWiFi w("ESP32-CAR AP", "12345678"); CHECK(w.begin()); CHECK(!strcmp(WiFi.lastSsid, "ESP32-CAR AP") && !strcmp(WiFi.lastPass, "12345678")); }
  { RafidEspWiFi w("open net"); CHECK(w.begin()); CHECK(WiFi.lastPass == nullptr); }
  { RafidEspWiFi w("short", "1234"); CHECK(!w.begin()); }                     // too short for WPA2
  { WiFi.apOk = false; RafidEspWiFi w("x", "12345678"); CHECK(!w.begin()); WiFi.apOk = true; }
  { WiFi.status_ = WL_CONNECTED; RafidEspWiFi w("router", "pw", true); CHECK(w.begin()); }
  { WiFi.status_ = WL_DISCONNECTED; unsigned long t0 = g_us; RafidEspWiFi w("router", "pw", true); CHECK(!w.begin()); CHECK(g_us - t0 >= 15000000UL); WiFi.status_ = WL_CONNECTED; }

  RafidEspWiFi w("AP", "12345678"); CHECK(w.begin()); CHECK(w.ws_.port == 81);
  RafidEspWiFi w2("AP", nullptr, false, 8080); CHECK(w2.ws_.port == 8080);
  CHECK(!w.connected()); w.sendLine("A1=1"); CHECK(w.ws_.sent.empty());
  w.ws_.fake(WStype_CONNECTED); CHECK(w.connected());
  w.ws_.fake(WStype_TEXT, "F,60");                         CHECK(w.readLine(b, sizeof b) && !strcmp(b, "F,60"));   // no newline needed
  w.ws_.fake(WStype_TEXT, "J,1,2\nS,0\n");                 CHECK(w.readLine(b, sizeof b) && !strcmp(b, "J,1,2")); CHECK(w.readLine(b, sizeof b) && !strcmp(b, "S,0")); CHECK(!w.readLine(b, sizeof b));
  w.ws_.fake(WStype_TEXT, "V3=1\nV4=0");                   CHECK(w.readLine(b, sizeof b) && !strcmp(b, "V3=1")); CHECK(w.readLine(b, sizeof b) && !strcmp(b, "V4=0"));
  w.sendLine("RAD,90,57"); CHECK(w.ws_.sent.size() == 1 && w.ws_.sent[0] == "RAD,90,57");
  w.ws_.fake(WStype_CONNECTED); w.ws_.fake(WStype_DISCONNECTED); CHECK(w.connected());     // two phones, one left
  w.ws_.fake(WStype_DISCONNECTED); CHECK(!w.connected()); w.ws_.fake(WStype_DISCONNECTED); CHECK(!w.connected());

  RafidEspApp app; RafidEspWiFi link("AP"); CHECK(app.begin(link));
  link.ws_.fake(WStype_CONNECTED); link.ws_.fake(WStype_TEXT, "ST,GOTO,45");
  app.stepperBegin(26, 27); g_us += 30000; app.update(); CHECK(app.stepperBusy());
}

static void testBle() {
  char b[64];
  RafidEspBLE ble("ESP32-CAR"); CHECK(ble.begin());
  BLEServer* srv = BLEDevice::server; BLECharacteristic* tx = srv->svc->ch[0]; BLECharacteristic* rx = srv->svc->ch[1];
  CHECK(!ble.connected()); ble.sendLine("A1=1"); CHECK(tx->notified.empty());
  srv->cbs->onConnect(srv); CHECK(ble.connected());
  // a line split over two BLE writes (default 20-byte packets) is reassembled
  rx->value = "ST,CFG,20"; rx->cbs->onWrite(rx); CHECK(!ble.readLine(b, sizeof b));
  rx->value = "48,16,40,150,0,1\n"; rx->cbs->onWrite(rx);
  CHECK(ble.readLine(b, sizeof b) && !strcmp(b, "ST,CFG,2048,16,40,150,0,1"));
  rx->value = "F,10\nF,20\n"; rx->cbs->onWrite(rx); CHECK(ble.readLine(b, sizeof b) && !strcmp(b, "F,10")); CHECK(ble.readLine(b, sizeof b) && !strcmp(b, "F,20"));
  ble.sendLine("STP,-123.45"); CHECK(tx->notified.size() == 1 && tx->notified[0] == "STP,-123.45\n");
  tx->notified.clear(); ble.sendLine("0123456789012345678901234567890123456789");     // 40 chars + newline: three packets
  std::string all; for (auto& s : tx->notified) { CHECK(s.size() <= 20); all += s; }
  CHECK(tx->notified.size() == 3 && all == "0123456789012345678901234567890123456789\n");
  int before = BLEDevice::adverts; srv->cbs->onDisconnect(srv); CHECK(!ble.connected() && BLEDevice::adverts == before + 1);
}

int main() {
  testBluetooth(); testWebSocket(); testBle();
  printf("%d adapter checks, %d failed\n", g_checks, g_fails);
  return g_fails ? 1 : 0;
}
