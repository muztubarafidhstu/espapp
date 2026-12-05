// Compiles one example sketch against the stand-in libraries and runs it with simulated phone commands.
// Built by run_tests.sh once per example; see the scenario for each example name below.
#include <functional>
#include <vector>
#include <string>
#include "Arduino.h"
#if defined(LINK_WS)
#include "WebSocketsServer.h"
#elif defined(LINK_BLE)
#include "BLEDevice.h"
#else
#include "BluetoothSerial.h"
#endif
#include EXAMPLE_FILE

static int g_fails = 0, g_checks = 0;
#define CHECK(c) do { g_checks++; if (!(c)) { g_fails++; printf("FAIL line %d: %s\n", __LINE__, #c); } } while (0)

// ---- talk to whatever link the example uses ---------------------------------------------
static void connectPhone() {
#if defined(LINK_WS)
  lastWs()->fake(WStype_CONNECTED);
#elif defined(LINK_BLE)
  BLEDevice::server->cbs->onConnect(BLEDevice::server);
#else
  lastBt()->client = true;
#endif
}
static void phoneSends(const char* line) {
#if defined(LINK_WS)
  lastWs()->fake(WStype_TEXT, line);
#elif defined(LINK_BLE)
  BLECharacteristic* rx = BLEDevice::server->svc->ch[1];
  rx->value = std::string(line) + "\n"; rx->cbs->onWrite(rx);
#else
  lastBt()->rx += std::string(line) + "\n";
#endif
}
static std::string phoneReceived() {
  std::string all;
#if defined(LINK_WS)
  for (auto& s : lastWs()->sent) all += s + "\n";
#elif defined(LINK_BLE)
  for (auto& s : BLEDevice::server->svc->ch[0]->notified) all += s;
#else
  all = lastBt()->tx;
#endif
  return all;
}
static void runFor(unsigned long ms, const char* repeatLine = nullptr) {
  for (unsigned long t = 0; t < ms; t++) {
    g_us += 1000;
    if (repeatLine && t % 100 == 0) phoneSends(repeatLine);      // a held button repeats about every 100 ms
    loop();
  }
}

int main() {
  setup();
  connectPhone();
  std::string name = EXAMPLE_NAME;
  bool rc = name == "RcCarBluetooth" || name == "RcCarWiFi" || name == "RcCarBLE" || name == "AllInOne";

  if (rc) {
    runFor(100, "F,100");
    const int LP = RAFIDESPAPP_PIN_LEFT_PWM, L1 = RAFIDESPAPP_PIN_LEFT_IN1, L2 = RAFIDESPAPP_PIN_LEFT_IN2;
    const int RP = RAFIDESPAPP_PIN_RIGHT_PWM, R1 = RAFIDESPAPP_PIN_RIGHT_IN1, R2 = RAFIDESPAPP_PIN_RIGHT_IN2;
    CHECK(g_duty[LP] > 0 && g_duty[RP] > 0);                      // ramping up on both motors
    runFor(3000, "F,100");
    CHECK(g_duty[LP] == 255 && g_duty[RP] == 255);                // full power after the ramp
    CHECK(g_pin[L1] == HIGH && g_pin[L2] == LOW && g_pin[R1] == HIGH && g_pin[R2] == LOW);   // forward
    phoneSends("S,0"); runFor(4500);
    CHECK(g_duty[LP] == 0 && g_duty[RP] == 0);                    // stopped by the soft deceleration
    runFor(100, "R,60"); runFor(3000, "R,60");
    CHECK(g_pin[L1] == HIGH && g_pin[R1] == LOW && g_pin[R2] == HIGH);   // spin right: left forward, right backward
    runFor(1500);                                                  // app goes quiet while driving: the failsafe stops it quickly
    CHECK(g_duty[LP] == 0 && g_duty[RP] == 0);
  }
  if (name == "AllInOne") {
    phoneSends("V1=1"); phoneSends("S1=30"); phoneSends("S2=150"); phoneSends("ST,GOTO,90"); runFor(2000);
    CHECK(g_pin[RAFIDESPAPP_PIN_SWITCH1] == HIGH);
    CHECK(g_servoAngle[RAFIDESPAPP_PIN_SERVO1] == 30 && g_servoAngle[RAFIDESPAPP_PIN_SERVO2] == 150);
    CHECK(phoneReceived().find("STP,90.00") != std::string::npos);
    CHECK(phoneReceived().find("A1=") != std::string::npos && phoneReceived().find("D2=") != std::string::npos);
  }
  if (name == "DashboardAndSwitches") {
    phoneSends("V1=1"); phoneSends("V3=1"); phoneSends("V12=40"); runFor(1200);
    CHECK(g_pin[RAFIDESPAPP_PIN_SWITCH1] == HIGH); CHECK(g_pin[RAFIDESPAPP_PIN_SWITCH3] == LOW);   // pin 3 is active low
    std::string rx = phoneReceived();
    CHECK(rx.find("A1=50.0") != std::string::npos);               // 2048 of 4095 is 50 percent
    CHECK(rx.find("D2=") != std::string::npos);
    CHECK(Serial.out.find("slider 12 = 40") != std::string::npos);
    phoneSends("V3=0"); runFor(50); CHECK(g_pin[RAFIDESPAPP_PIN_SWITCH3] == HIGH);
  }
  if (name == "ServoArm") {
    const int S1 = RAFIDESPAPP_PIN_SERVO1, S2 = RAFIDESPAPP_PIN_SERVO2, S3 = RAFIDESPAPP_PIN_SERVO3, S4 = RAFIDESPAPP_PIN_SERVO4;
    CHECK(g_servoAngle[S1] == 90 && g_servoAngle[S4] == 90);                // all start in the middle
    phoneSends("S1=10"); phoneSends("S3=170"); phoneSends("S9=5"); runFor(50);
    CHECK(g_servoAngle[S1] == 10 && g_servoAngle[S3] == 170);               // base and elbow moved
    CHECK(g_servoAngle[S2] == 90);                                     // shoulder untouched, servo 9 ignored
  }
  if (name == "StepperControl") {
    phoneSends("ST,CFG,200,16,60,300,0,1"); phoneSends("ST,GOTO,90"); runFor(1500);
    CHECK(phoneReceived().find("STP,90.00") != std::string::npos);
    CHECK(Serial.out.find("angle 90") != std::string::npos);
  }
  if (name == "RadarServo") {
    runFor(1000);
    std::string rx = phoneReceived();
    CHECK(rx.find("RAD,0,17") != std::string::npos && rx.find("RAD,2,17") != std::string::npos && rx.find("RAD,10,17") != std::string::npos);
    CHECK(g_servoAngle[RAFIDESPAPP_PIN_SERVO1] >= 0);
  }
  if (name == "RadarStepper360") {
    runFor(8000);
    std::string rx = phoneReceived();
    CHECK(rx.find("RAD,5,17") != std::string::npos && rx.find("RAD,10,17") != std::string::npos && rx.find("RAD,90,17") != std::string::npos);
  }
  phoneSends("PING,424242"); runFor(30);                          // every example answers the app's latency probe
  CHECK(phoneReceived().find("PONG,424242") != std::string::npos);
  printf("%s: %d checks, %d failed\n", EXAMPLE_NAME, g_checks, g_fails);
  return g_fails ? 1 : 0;
}
