#pragma once
#include "Arduino.h"
#include <functional>
#include <vector>
// stand-in written from memory of the arduinoWebSockets server API
enum WStype_t { WStype_ERROR, WStype_DISCONNECTED, WStype_CONNECTED, WStype_TEXT };
class WebSocketsServer;
inline WebSocketsServer*& lastWs() { static WebSocketsServer* p = nullptr; return p; }
class WebSocketsServer {
 public:
  explicit WebSocketsServer(uint16_t p) : port(p) { lastWs() = this; }
  uint16_t port;
  std::function<void(uint8_t, WStype_t, uint8_t*, size_t)> cb;
  std::vector<std::string> sent;
  void begin() {}
  void loop() {}
  void onEvent(std::function<void(uint8_t, WStype_t, uint8_t*, size_t)> f) { cb = f; }
  bool broadcastTXT(const char* payload, size_t length = 0) { sent.push_back(length ? std::string(payload, length) : std::string(payload)); return true; }
  void fake(WStype_t t, const char* text = "") { std::string s(text); if (cb) cb(0, t, (uint8_t*)&s[0], s.size()); }
};
