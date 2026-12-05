/*
  rafidespapp_wifi.h - Wi-Fi WebSocket link, port 81 by default.

  Needs the library "WebSockets" by Markus Sattler (Library Manager).

  Access point mode (default): the ESP makes its own Wi-Fi network. Join it with the phone,
  then connect the app to  ws://192.168.4.1:81

      RafidEspWiFi phoneLink("ESP32-CAR AP", "12345678");   // password 8+ characters, or leave it out for an open network

  Router mode: the ESP joins your Wi-Fi. The address is printed on Serial.

      RafidEspWiFi phoneLink("MyRouter", "routerPassword", true);
*/
#pragma once
#include <WiFi.h>
#include <WebSocketsServer.h>
#include "rafidespapp_link.h"

class RafidEspWiFi : public RafidEspLink {
 public:
  RafidEspWiFi(const char* ssid, const char* password = nullptr, bool joinRouter = false,
                      uint16_t port = 81)
      : ssid_(ssid), pass_(password), station_(joinRouter), port_(port), ws_(port) {}

  bool begin() override {
    if (station_) {
      WiFi.mode(WIFI_STA);
      WiFi.begin(ssid_, pass_);
      unsigned long t0 = millis();
      while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) delay(100);
      if (WiFi.status() != WL_CONNECTED) return false;
      Serial.print("ESP Control: connect the app to ws://");
      Serial.print(WiFi.localIP());
      Serial.print(":");
      Serial.println(port_);
    } else {
      WiFi.mode(WIFI_AP);
      bool hasPass = pass_ && pass_[0];
      if (hasPass && strlen(pass_) < 8) {
        Serial.println("ESP Control: the Wi-Fi password must be at least 8 characters");
        return false;
      }
      bool ok = hasPass ? WiFi.softAP(ssid_, pass_) : WiFi.softAP(ssid_);
      if (!ok) return false;
      Serial.print("ESP Control: join the network, then connect the app to ws://");
      Serial.print(WiFi.softAPIP());
      Serial.print(":");
      Serial.println(port_);
    }
    ws_.begin();
    ws_.onEvent([this](uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
      this->onEvent(num, type, payload, length);
    });
    return true;
  }

  bool readLine(char* out, size_t max) override {
    if (q_.pop(out, max)) return true;
    ws_.loop();
    return q_.pop(out, max);
  }

  void sendLine(const char* line) override {
    if (clients_ > 0) ws_.broadcastTXT(line);                 // one WebSocket message = one line
  }

  bool connected() override { return clients_ > 0; }

 private:
  void onEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
    (void)num;
    if (type == WStype_CONNECTED) {
      clients_++;
    } else if (type == WStype_DISCONNECTED) {
      if (clients_ > 0) clients_--;
    } else if (type == WStype_TEXT) {
      q_.feed((const char*)payload, length);
      q_.endLine();                                           // a message ends a line even without a newline
    }
  }

  const char* ssid_;
  const char* pass_;
  bool station_;
  uint16_t port_;
  WebSocketsServer ws_;
  RafidEspLineQueue q_;
  volatile uint8_t clients_ = 0;
};
