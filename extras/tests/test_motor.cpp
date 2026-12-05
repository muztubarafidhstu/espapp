// Host test for RafidEspMotor, built three ways: generic board, ESP32 package 2.x, ESP32 package 3.x.
#include "Arduino.h"
#include "rafidespapp_motor.h"
static int g_fails = 0, g_checks = 0;
#define CHECK(c) do { g_checks++; if (!(c)) { g_fails++; printf("FAIL line %d: %s\n", __LINE__, #c); } } while (0)
int main() {
  RafidEspMotor m; m.begin(25, 26, 27);
  m.set(60);   CHECK(g_pin[26] == HIGH && g_pin[27] == LOW && g_duty[25] == 153);
  m.set(-100); CHECK(g_pin[26] == LOW && g_pin[27] == HIGH && g_duty[25] == 255);
  m.set(0);    CHECK(g_pin[26] == LOW && g_pin[27] == LOW && g_duty[25] == 0);
  m.set(150);  CHECK(g_duty[25] == 255 && g_pin[26] == HIGH);
  m.set(-250); CHECK(g_duty[25] == 255 && g_pin[27] == HIGH);
  RafidEspMotor r; r.begin(14, 12, 13, true);
  r.set(60);   CHECK(g_pin[12] == LOW && g_pin[13] == HIGH && g_duty[14] == 153);     // reversed wiring
  m.set(40);   CHECK(g_duty[25] == 102);                                              // two motors do not disturb each other
  RafidEspMotor d; d.beginPwmDir(32, 33);
  d.set(40);   CHECK(g_pin[33] == HIGH && g_duty[32] == 102);
  d.set(-40);  CHECK(g_pin[33] == LOW && g_duty[32] == 102);
  d.stop();    CHECK(g_duty[32] == 0);
  printf("%d motor checks, %d failed\n", g_checks, g_fails);
  return g_fails ? 1 : 0;
}
