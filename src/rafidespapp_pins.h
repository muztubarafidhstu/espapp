/*
  rafidespapp_pins.h - suggested pins for each board, so the same example runs on all of them.

  Boards: ESP32 DevKit 30-pin (default), ESP32-S3 and ESP32-C3. The chip is picked from the board
  you select in the Arduino IDE. Change a number here (or just in your sketch) to match your wiring.
  Pins were chosen to avoid flash, USB and boot (strapping) pins. Each feature has its own group; the
  groups may share pin numbers, so do not use two groups together unless the table says they are free.

  The same table is shown in the app (Settings > Board).
*/
#pragma once

#if defined(CONFIG_IDF_TARGET_ESP32C6) || defined(CONFIG_IDF_TARGET_ESP32H2) || \
    defined(CONFIG_IDF_TARGET_ESP32S2) || defined(CONFIG_IDF_TARGET_ESP32P4)
#error "rafidespapp_pins.h has pin suggestions for the ESP32, ESP32-S3 and ESP32-C3. Use your own pin numbers on this chip."
#endif

#if defined(CONFIG_IDF_TARGET_ESP32S3)
#define RAFIDESPAPP_BOARD_NAME   "ESP32-S3"
#define RAFIDESPAPP_HAS_CLASSIC  0
#define RAFIDESPAPP_PIN_LEFT_PWM    4
#define RAFIDESPAPP_PIN_LEFT_IN1    5
#define RAFIDESPAPP_PIN_LEFT_IN2    6
#define RAFIDESPAPP_PIN_RIGHT_PWM   7
#define RAFIDESPAPP_PIN_RIGHT_IN1   15
#define RAFIDESPAPP_PIN_RIGHT_IN2   16
#define RAFIDESPAPP_PIN_STEP        17
#define RAFIDESPAPP_PIN_DIR         18
#define RAFIDESPAPP_PIN_EN          8
#define RAFIDESPAPP_PIN_SERVO1      9
#define RAFIDESPAPP_PIN_SERVO2      10
#define RAFIDESPAPP_PIN_SERVO3      11
#define RAFIDESPAPP_PIN_SERVO4      12
#define RAFIDESPAPP_PIN_RADAR_TRIG  21
#define RAFIDESPAPP_PIN_RADAR_ECHO  47
#define RAFIDESPAPP_PIN_SWITCH1     13
#define RAFIDESPAPP_PIN_SWITCH2     14
#define RAFIDESPAPP_PIN_SWITCH3     38
#define RAFIDESPAPP_PIN_BUTTON      2
#define RAFIDESPAPP_PIN_SENSOR      1
#elif defined(CONFIG_IDF_TARGET_ESP32C3)
#define RAFIDESPAPP_BOARD_NAME   "ESP32-C3"
#define RAFIDESPAPP_HAS_CLASSIC  0
#define RAFIDESPAPP_PIN_LEFT_PWM    0
#define RAFIDESPAPP_PIN_LEFT_IN1    1
#define RAFIDESPAPP_PIN_LEFT_IN2    3
#define RAFIDESPAPP_PIN_RIGHT_PWM   4
#define RAFIDESPAPP_PIN_RIGHT_IN1   5
#define RAFIDESPAPP_PIN_RIGHT_IN2   6
#define RAFIDESPAPP_PIN_STEP        7
#define RAFIDESPAPP_PIN_DIR         10
#define RAFIDESPAPP_PIN_EN          -1
#define RAFIDESPAPP_PIN_SERVO1      0
#define RAFIDESPAPP_PIN_SERVO2      1
#define RAFIDESPAPP_PIN_SERVO3      3
#define RAFIDESPAPP_PIN_SERVO4      4
#define RAFIDESPAPP_PIN_RADAR_TRIG  5
#define RAFIDESPAPP_PIN_RADAR_ECHO  6
#define RAFIDESPAPP_PIN_SWITCH1     5
#define RAFIDESPAPP_PIN_SWITCH2     6
#define RAFIDESPAPP_PIN_SWITCH3     7
#define RAFIDESPAPP_PIN_BUTTON      3
#define RAFIDESPAPP_PIN_SENSOR      4
#else   // original ESP32, 30-pin DevKit
#define RAFIDESPAPP_BOARD_NAME   "ESP32 DevKit (30-pin)"
#define RAFIDESPAPP_HAS_CLASSIC  1
#define RAFIDESPAPP_PIN_LEFT_PWM    25
#define RAFIDESPAPP_PIN_LEFT_IN1    26
#define RAFIDESPAPP_PIN_LEFT_IN2    27
#define RAFIDESPAPP_PIN_RIGHT_PWM   32
#define RAFIDESPAPP_PIN_RIGHT_IN1   33
#define RAFIDESPAPP_PIN_RIGHT_IN2   23
#define RAFIDESPAPP_PIN_STEP        18
#define RAFIDESPAPP_PIN_DIR         19
#define RAFIDESPAPP_PIN_EN          21
#define RAFIDESPAPP_PIN_SERVO1      13
#define RAFIDESPAPP_PIN_SERVO2      14
#define RAFIDESPAPP_PIN_SERVO3      16
#define RAFIDESPAPP_PIN_SERVO4      17
#define RAFIDESPAPP_PIN_RADAR_TRIG  22
#define RAFIDESPAPP_PIN_RADAR_ECHO  34
#define RAFIDESPAPP_PIN_SWITCH1     22
#define RAFIDESPAPP_PIN_SWITCH2     4
#define RAFIDESPAPP_PIN_SWITCH3     16
#define RAFIDESPAPP_PIN_BUTTON      35
#define RAFIDESPAPP_PIN_SENSOR      34
#endif
