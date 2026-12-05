#pragma once
#include "Arduino.h"
enum { WIFI_AP = 1, WIFI_STA = 2 };
enum { WL_CONNECTED = 3, WL_DISCONNECTED = 6 };
struct WiFiClass {
  int status_ = WL_CONNECTED; bool apOk = true; const char* lastSsid = nullptr; const char* lastPass = nullptr;
  void mode(int) {}
  bool softAP(const char* s, const char* p = nullptr) { lastSsid = s; lastPass = p; return apOk; }
  void begin(const char* s, const char* p) { lastSsid = s; lastPass = p; }
  int status() { return status_; }
  IPAddress softAPIP() { return IPAddress(); }
  IPAddress localIP() { return IPAddress(); }
};
extern WiFiClass WiFi;
