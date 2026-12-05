#!/bin/sh
# Builds and runs the host tests. No board needed: the Arduino and ESP32 libraries are replaced by
# small stand-ins in mock/ and time is simulated. Usage: sh run_tests.sh
set -e
cd "$(dirname "$0")"
SRC=../../src
FLAGS="-std=gnu++11 -Wall -Wextra -g -fsanitize=address,undefined -fno-sanitize-recover=undefined -I mock -I $SRC"
g++ $FLAGS test_core.cpp $SRC/rafidespapp.cpp mock/mock.cpp -o /tmp/espcontrol_test_core
/tmp/espcontrol_test_core
g++ $FLAGS test_adapters.cpp $SRC/rafidespapp.cpp mock/mock.cpp mock/mock_extra.cpp -o /tmp/espcontrol_test_adapters
/tmp/espcontrol_test_adapters
g++ $FLAGS test_motor.cpp mock/mock.cpp -o /tmp/espcontrol_test_motor && /tmp/espcontrol_test_motor
g++ $FLAGS -DARDUINO_ARCH_ESP32 -DESP_ARDUINO_VERSION_MAJOR=2 test_motor.cpp mock/mock.cpp -o /tmp/espcontrol_test_motor2 && /tmp/espcontrol_test_motor2
g++ $FLAGS -DARDUINO_ARCH_ESP32 -DESP_ARDUINO_VERSION_MAJOR=3 test_motor.cpp mock/mock.cpp -o /tmp/espcontrol_test_motor3 && /tmp/espcontrol_test_motor3

# every example sketch: compile against the stand-ins and run with simulated phone commands
EX=../../examples
for variant in 3 2; do
  for d in $EX/*/; do
    n=$(basename "$d")
    case "$n" in RcCarWiFi) L=-DLINK_WS;; RcCarBLE) L=-DLINK_BLE;; *) L=;; esac
    g++ $FLAGS -DARDUINO_ARCH_ESP32 -DESP_ARDUINO_VERSION_MAJOR=$variant $L \
        -DEXAMPLE_FILE="\"$d$n.ino\"" -DEXAMPLE_NAME="\"$n\"" \
        test_examples.cpp $SRC/rafidespapp.cpp mock/mock.cpp mock/mock_extra.cpp -o /tmp/espcontrol_ex_$n
    printf "core v$variant  "; /tmp/espcontrol_ex_$n
  done
done
