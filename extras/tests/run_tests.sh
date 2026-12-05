#!/bin/sh
# Builds and runs the host tests. No board needed: the Arduino and ESP32 libraries are replaced by
# small stand-ins in mock/ and time is simulated. Usage: sh run_tests.sh
set -e
cd "$(dirname "$0")"
SRC=../../src
OUT=${TMPDIR:-/tmp}/rafidespapp_tests
mkdir -p "$OUT"
FLAGS="-std=gnu++11 -Wall -Wextra -g -fsanitize=address,undefined -fno-sanitize-recover=undefined -I mock -I $SRC"
g++ $FLAGS test_core.cpp $SRC/rafidespapp.cpp mock/mock.cpp -o $OUT/core
$OUT/core
g++ $FLAGS test_adapters.cpp $SRC/rafidespapp.cpp mock/mock.cpp mock/mock_extra.cpp -o $OUT/adapters
$OUT/adapters
g++ $FLAGS test_motor.cpp mock/mock.cpp -o $OUT/motor && $OUT/motor
g++ $FLAGS -DARDUINO_ARCH_ESP32 -DESP_ARDUINO_VERSION_MAJOR=2 test_motor.cpp mock/mock.cpp -o $OUT/motor2 && $OUT/motor2
g++ $FLAGS -DARDUINO_ARCH_ESP32 -DESP_ARDUINO_VERSION_MAJOR=3 test_motor.cpp mock/mock.cpp -o $OUT/motor3 && $OUT/motor3

EX=../../examples
FAIL=0

# every example sketch, on every board: compile against the stand-ins and run with simulated phone commands
run_example() {   # board, board define, core variant, example, harness link flag, extra defines, label
  g++ $FLAGS $2 -DARDUINO_ARCH_ESP32 -DESP_ARDUINO_VERSION_MAJOR=$3 $5 $6 \
      -DEXAMPLE_FILE="\"$EX/$4/$4.ino\"" -DEXAMPLE_NAME="\"$4\"" \
      test_examples.cpp $SRC/rafidespapp.cpp mock/mock.cpp mock/mock_extra.cpp -o $OUT/ex_$1_$4_$3$7
  printf "%-6s core v$3  " "$1$7"; $OUT/ex_$1_$4_$3$7
}
# an example that must refuse to compile on a board, with a clear message
expect_error() {  # board, board define, example, text the error must contain
  if msg=$(g++ -fsyntax-only $FLAGS $2 -DARDUINO_ARCH_ESP32 -DESP_ARDUINO_VERSION_MAJOR=3 \
      -DEXAMPLE_FILE="\"$EX/$3/$3.ino\"" -DEXAMPLE_NAME="\"$3\"" test_examples.cpp 2>&1); then
    echo "FAIL: $3 compiled on $1 but should not"; FAIL=1
  elif echo "$msg" | grep -q "$4"; then
    printf "%-6s %-22s refused as expected (%s)\n" "$1" "$3" "$4"
  else
    echo "FAIL: $3 on $1 failed with a different error"; echo "$msg" | head -5; FAIL=1
  fi
}

for entry in esp32:-DCONFIG_IDF_TARGET_ESP32 s3:-DCONFIG_IDF_TARGET_ESP32S3 c3:-DCONFIG_IDF_TARGET_ESP32C3; do
  board=${entry%%:*}; bdef=${entry#*:}
  if [ "$board" = esp32 ]; then variants="3 2"; else variants="3"; fi
  for variant in $variants; do
    for d in $EX/*/; do
      n=$(basename "$d")
      case "$n" in
        RcCarWiFi) L=-DLINK_WS;;
        RcCarBLE) L=-DLINK_BLE;;
        RcCarBluetooth) L=;;
        *) if [ "$board" = esp32 ]; then L=; else L=-DLINK_BLE; fi;;     # rafidespapp_auto.h: Classic on the DevKit, BLE elsewhere
      esac
      if [ "$n" = RcCarBluetooth ] && [ "$board" != esp32 ]; then expect_error $board "$bdef" $n "Bluetooth Classic exists only"; continue; fi
      if [ "$n" = AllInOne ] && [ "$board" = c3 ]; then expect_error $board "$bdef" $n "needs more pins than the ESP32-C3"; continue; fi
      run_example $board "$bdef" $variant $n "$L" "" "" || FAIL=1
    done
  done
done

# the link can be forced with one line, on any board
run_example esp32 -DCONFIG_IDF_TARGET_ESP32 3 AllInOne "-DLINK_WS" "-DRAFIDESPAPP_LINK_WIFI" -wifi || FAIL=1
run_example esp32 -DCONFIG_IDF_TARGET_ESP32 3 DashboardAndSwitches "-DLINK_BLE" "-DRAFIDESPAPP_LINK_BLE" -ble || FAIL=1
run_example s3 -DCONFIG_IDF_TARGET_ESP32S3 3 DashboardAndSwitches "-DLINK_WS" "-DRAFIDESPAPP_LINK_WIFI" -wifi || FAIL=1
run_example c3 -DCONFIG_IDF_TARGET_ESP32C3 3 RadarStepper360 "-DLINK_WS" "-DRAFIDESPAPP_LINK_WIFI" -wifi || FAIL=1

[ "$FAIL" = 0 ] || { echo "SOME TESTS FAILED"; exit 1; }
echo "ALL OK"
