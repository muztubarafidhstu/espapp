# RafidEspApp

An Arduino library for the **ESP Control** phone app. This repository holds both: the library at the top level, and the Android app in [`android/`](android/). Download the APK and the library zip from [Releases](https://github.com/muztubarafidhstu/espapp/releases). Install it, include it, and your ESP32 understands everything the app sends: RC car buttons and joystick, switches and sliders, servo arm, stepper page, and it can send sensor values back to the live dashboard and the radar.

```cpp
#include <rafidespapp.h>
#include <rafidespapp_bluetooth.h>

RafidEspBluetooth phoneLink("ESP32-CAR");
RafidEspApp app;

void drive(int left, int right) {      // -100 .. 100, already ramped by the app's acceleration / deceleration
  // send left and right to your motor driver
}

void setup() {
  app.onDrive(drive);
  app.begin(phoneLink);
}

void loop() { app.update(); }
```

That is a complete RC car sketch. Connect the phone to "ESP32-CAR" and the buttons and joystick work.

## What you get

| The app does this | The library does this for you |
|---|---|
| RC car buttons and joystick | Parses the commands, applies the **acceleration and deceleration** from the app's Drive tuning sheet, calls `onDrive(left, right)` about 50 times a second |
| Control Switch page | `mapSwitch(1, 16)` turns virtual pin 1 into GPIO 16. Sliders arrive in `onVirtual()` |
| Servo Arm page | `onServo(n, angle)` for servo 1 (base), 2, 3, 4 |
| Stepper page | A built-in stepper engine: STEP/DIR pulses with a smooth trapezoid ramp. No extra stepper library |
| Dashboard gauges | `sendAnalog(1, 23.4)` fills gauge A1, `sendDigital(2, true)` fills D2 |
| Radar page | `sendRadar(angle, cm)` |
| Signal and latency tiles | Work with no code at all |
| Losing the signal | Failsafe: no command for 600 ms stops the drive, even on a lost connection |

## Install

1. Download `RafidEspApp.zip`.
2. Arduino IDE: **Sketch > Include Library > Add .ZIP Library...** and pick the zip. (Do not unzip it first.)
3. **File > Examples > RafidEspApp** and open one, for example `RcCarBluetooth`.
4. Pick your board (Tools > Board > esp32 > ESP32 Dev Module), upload, and connect from the app.

Needs the **esp32 board package** by Espressif (Boards Manager), version 2.x, 3.x or 4.x. On 4.x the BLE link uses the new BLEStream class; nothing changes in your sketch.

Extra libraries, only for the examples that use them (install from Library Manager):

| Library | Needed by |
|---|---|
| `WebSockets` by Markus Sattler | Wi-Fi link (`rafidespapp_wifi.h`) |
| `ESP32Servo` by Kevin Harrington | Servo and radar examples |

Bluetooth Classic and BLE come with the esp32 board package.

## Choosing a link

Include **one** link header and make one link object. Name it anything except `link`: the ESP32 core already has a function called `link`, so `RafidEspBluetooth link(...)` does not compile. The rest of your sketch is the same whichever you pick.

| Link | Header | Class | Boards | In the app |
|---|---|---|---|---|
| Bluetooth Classic | `rafidespapp_bluetooth.h` | `RafidEspBluetooth phoneLink("name")` | **Original ESP32 only** (WROOM, WROVER). The S3, C3 and C6 have no Bluetooth Classic | Connection chip, Classic, tap the name |
| Bluetooth LE | `rafidespapp_ble.h` | `RafidEspBLE phoneLink("name")` | Any ESP32 with BLE (original, S3, C3, C6) | Connection chip, BLE, Scan, tap the name |
| Wi-Fi (own network) | `rafidespapp_wifi.h` | `RafidEspWiFi phoneLink("ssid", "password")` | Any ESP32 | Join the ESP's Wi-Fi, then connection chip, Wi-Fi, tap `ws://192.168.4.1:81` |
| Wi-Fi (your router) | `rafidespapp_wifi.h` | `RafidEspWiFi phoneLink("router", "pass", true)` | Any ESP32 | Connection chip, Wi-Fi, type the address printed on Serial and tap Add |

The Wi-Fi password must be 8 characters or longer, or leave it out for an open network. On the S3 and C3, including `rafidespapp_bluetooth.h` stops the build with a clear message, because those chips have no Bluetooth Classic.

BLE note: the phone may split a long command into 20-byte pieces, so every command ends with a newline. The app already does this. If you test BLE with another tool, end each line with `\n`.

## Boards: ESP32 DevKit, ESP32-S3 and ESP32-C3

The library, the examples and the app all work on the **ESP32 DevKit (30-pin)**, the **ESP32-S3** and the **ESP32-C3**.

| | ESP32 DevKit 30-pin | ESP32-S3 | ESP32-C3 |
|---|---|---|---|
| Bluetooth Classic | yes | no | no |
| Bluetooth LE | yes | yes | yes |
| Wi-Fi | yes | yes | yes |
| Default link of `RafidEspAuto` | Bluetooth Classic | BLE | BLE |

**`rafidespapp_auto.h`** picks the right link for the board you selected in the Arduino IDE, so the same sketch runs on all three:

```cpp
#include <rafidespapp.h>
#include <rafidespapp_auto.h>      // Classic on the DevKit, BLE on the S3 and C3

RafidEspAuto phoneLink("ESP32-CAR");
RafidEspApp app;
```

To force a link, add one line **before** the includes: `#define RAFIDESPAPP_LINK_BLE` or `#define RAFIDESPAPP_LINK_WIFI`.

**`rafidespapp_pins.h`** holds suggested pins for each board (the examples use them as `RAFIDESPAPP_PIN_LEFT_PWM` and so on). They avoid the flash, USB and boot pins. The groups (motors, stepper, servos, radar, switches) may share pin numbers, so do not use two groups together unless the examples do. The ESP32-C3 has only about 8 free pins: use one feature at a time. The same table is in the app under Settings > Board.

| Function | ESP32 DevKit 30-pin | ESP32-S3 | ESP32-C3 |
|---|---|---|---|
| Left motor PWM | GPIO 25 | GPIO 4 | GPIO 0 |
| Left motor IN1 | GPIO 26 | GPIO 5 | GPIO 1 |
| Left motor IN2 | GPIO 27 | GPIO 6 | GPIO 3 |
| Right motor PWM | GPIO 32 | GPIO 7 | GPIO 4 |
| Right motor IN1 | GPIO 33 | GPIO 15 | GPIO 5 |
| Right motor IN2 | GPIO 23 | GPIO 16 | GPIO 6 |
| Stepper STEP | GPIO 18 | GPIO 17 | GPIO 7 |
| Stepper DIR | GPIO 19 | GPIO 18 | GPIO 10 |
| Stepper EN (optional, -1 = none) | GPIO 21 | GPIO 8 | none |
| Servo 1 (base) | GPIO 13 | GPIO 9 | GPIO 0 |
| Servo 2 | GPIO 14 | GPIO 10 | GPIO 1 |
| Servo 3 | GPIO 16 | GPIO 11 | GPIO 3 |
| Servo 4 | GPIO 17 | GPIO 12 | GPIO 4 |
| Ultrasonic TRIG | GPIO 22 | GPIO 21 | GPIO 5 |
| Ultrasonic ECHO (3.3 V only) | GPIO 34 | GPIO 47 | GPIO 6 |
| Switch 1 output | GPIO 22 | GPIO 13 | GPIO 5 |
| Switch 2 output | GPIO 4 | GPIO 14 | GPIO 6 |
| Switch 3 output (active low) | GPIO 16 | GPIO 38 | GPIO 7 |
| Button input | GPIO 35 | GPIO 2 | GPIO 3 |
| Analog sensor input | GPIO 34 | GPIO 1 | GPIO 4 |

Pins to avoid:

| Board | Do not use |
|---|---|
| ESP32 DevKit (30-pin) | GPIO6-11: connected to the flash, never use; GPIO12 (and 0, 2, 5, 15): boot pins. GPIO12 pulled high at power-up can stop the board from booting; GPIO34, 35, 36, 39: input only, no pull-ups; GPIO1 and 3: the USB serial port |
| ESP32-S3 | GPIO26-32: flash and PSRAM, never use; GPIO33-37: also taken when the module has octal PSRAM (R8 modules); GPIO19 and 20: USB; GPIO0, 3, 45, 46: boot (strapping) pins; GPIO43 and 44: the serial port (TX, RX) |
| ESP32-C3 | GPIO12-17: flash, not available; GPIO2, 8, 9: boot (strapping) pins; GPIO8 drives the on-board LED on some boards; GPIO18 and 19: USB; GPIO20 and 21: the serial port (RX, TX) |

Check your own module's datasheet: boards differ (for example, S3 modules with octal PSRAM also use GPIO 33 to 37).

## API

All of this is on one object: `RafidEspApp app;`

### Setup and loop

| Call | What it does |
|---|---|
| `bool begin(phoneLink)` | Starts the link. Call once in `setup()`. Returns `false` if the link could not start |
| `void update()` | Call in `loop()`, as often as you can. Reads commands, runs the ramp, the stepper and the failsafe |
| `void handleLine("F,60")` | Feed a command yourself, for testing |

Keep `loop()` free of long `delay()` calls. The stepper pulses and the failsafe are driven from `update()`.

### Callbacks (plain functions)

| Call | Your function | When |
|---|---|---|
| `onDrive(f)` | `void f(int left, int right)` | About 50 times a second while the drive is moving. Values are -100 to 100, **after** the acceleration / deceleration ramp |
| `onVirtual(f)` | `void f(int vpin, int value)` | A switch (0 or 1) or slider (0 to 100) changed. Called after any `mapSwitch` has already acted |
| `onServo(f)` | `void f(int servo, int angle)` | Servo 1 and up, angle 0 to 180 |
| `onUnknown(f)` | `void f(const char* line)` | A line this library does not know. Add your own commands |
| `onTimeout(f)` | `void f()` | Once, when no command arrived for the failsafe time. This also happens after a normal release of the controls |
| `onResume(f)` | `void f()` | Once, when commands start again |

### Drive

| Call | What it does |
|---|---|
| `setAccel(0..100)` / `setDecel(0..100)` | Starting values, same scale as the app's sheet (default 60 and 50). The app overrides them when you change the sliders. 0 is about 4 seconds from zero to full, 100 is about 0.2 seconds |
| `enableRamp(false)` | The callback gets the requested speed at once, no ramp |
| `setFailsafeMs(ms)` | Default 600. `0` turns the failsafe off |
| `stopDrive()` | Target speed to zero (still slows by the deceleration setting) |
| `driveLeft()`, `driveRight()` | The values last given to `onDrive` |
| `targetLeft()`, `targetRight()` | What the app asked for |
| `connected()` | Is a phone connected to the link? |
| `commandAgeMs()` | Milliseconds since the last command |

The failsafe does a hard stop only if the car was still being driven. After a normal Stop the deceleration setting still applies.

### Switches and sliders

```cpp
app.mapSwitch(1, 16);          // virtual pin 1 -> GPIO 16 (HIGH = on)
app.mapSwitch(3, 18, false);   // active-low relay board: on = LOW
int level = app.value(12);     // last value of virtual pin 12, for example a slider
```

Up to 16 mapped switches. Slider values are 0 to 100.

### Sending values back

| Call | App side |
|---|---|
| `sendAnalog(n, value, decimals = 1)` | Dashboard gauge **A**n (A1 to A4) |
| `sendDigital(n, bool)` | Dashboard gauge **D**n (D1 to D5) |
| `sendRadar(angleDeg, distanceCm)` | Radar page. Use 0 for "nothing seen" |
| `sendLine("text")` | Any line, for your own use |

Use `RafidEspEvery` so you do not flood the link:

```cpp
RafidEspEvery every500ms(500);
...
if (every500ms.ready()) app.sendAnalog(1, temperature);
```

### Stepper

Wire a STEP/DIR driver (A4988, DRV8825, TB6600, ...). The app's Stepper page can jog, move by degrees, go to an angle, zero, and change speed, acceleration, steps per revolution, microstep, direction and hold torque. You only set starting values:

```cpp
app.stepperBegin(26, 27, 14);            // STEP, DIR, EN (EN optional, active low)
app.stepperConfig(200, 16, 60, 300);     // 200 steps/rev, 1/16 microstep, 60 rpm, 300 rpm per second
```

| Call | What it does |
|---|---|
| `stepperGoto(deg)` | Absolute angle |
| `stepperMove(deg)` | Relative, negative = counter-clockwise |
| `stepperRun(rpm)` | Run until stopped. Negative = counter-clockwise |
| `stepperStop()` | Decelerate to a stop |
| `stepperZero()` | The current position becomes 0 degrees |
| `stepperEnable(bool)` | Release or hold the motor |
| `stepperAngle()` | Current angle in degrees |
| `stepperBusy()` | Moving or about to move |
| `stepperPulseUs(us)` | STEP pulse width, default 4 us |
| `stepperTelemetry(bool)` | Send `STP,<deg>` so the app shows the live angle (default on) |

**Limit:** the pulses are made in software from `update()`, so the top speed depends on how often `loop()` runs: the faster your loop, the faster the motor can turn. If the motor stalls or sounds rough at high speed, lower the rpm or the microstep in the app, or keep `loop()` shorter. Do not use `delay()` in `loop()` while the stepper moves. For very high step rates a hardware (RMT or LEDC) stepper library is the better tool.

### Drive motors

`rafidespapp_motor.h` is a small helper for a DC motor driver, so the RC examples are only a few lines. It uses the right PWM calls for both esp32 core 2.x and 3.x.

```cpp
#include <rafidespapp_motor.h>
RafidEspMotor left, right;

left.begin(25, 26, 27);            // PWM pin, IN1, IN2   (L298N, TB6612, ...)
right.beginPwmDir(14, 12);         // PWM pin, DIR pin    (drivers with one direction pin)
left.set(60);                      // 60 percent forward, -60 backward, 0 stop
```

Add `reverse = true` as an extra argument to flip a motor that is wired the wrong way round.

## Examples

All examples run on the ESP32 DevKit, the ESP32-S3 and the ESP32-C3, except where the table says otherwise. They use the pins in `rafidespapp_pins.h`.

| Example | Link | Shows |
|---|---|---|
| `RcCarBluetooth` | Bluetooth Classic, **DevKit only** | RC car, buttons, joystick, acceleration and deceleration |
| `RcCarBLE` | BLE | The same over BLE (any board) |
| `RcCarWiFi` | Wi-Fi | The same over Wi-Fi (any board) |
| `DashboardAndSwitches` | auto | Switches to GPIOs, a slider, live gauges A1 and D2 |
| `ServoArm` | auto | Four-servo arm |
| `StepperControl` | auto | The Stepper page |
| `RadarServo` | auto | HC-SR04 on a servo, 0 to 180 degrees |
| `RadarStepper360` | auto | HC-SR04 on a stepper, full 360 degrees |
| `AllInOne` | auto | Everything together, to copy parts from. DevKit and S3 only: the C3 has too few pins |

"auto" means `rafidespapp_auto.h`: Bluetooth Classic on the DevKit, BLE on the S3 and C3.

## Protocol (for your own code or other boards)

One text line per action, ending in a newline.

| App to ESP | Meaning |
|---|---|
| `F,60` `B,60` `L,60` `R,60` | Forward, backward, spin left, spin right at 60 percent. The app repeats the line about every 100 ms while a button is held |
| `S,0` | Stop |
| `J,40,-80` | Joystick x and y, -100 to 100 |
| `ACC,70` `DEC,40` | Acceleration and deceleration setting, 0 to 100 |
| `V3=1`, `V12=40` | Virtual pin 3 on, slider on pin 12 at 40 |
| `S2=120` | Servo 2 to 120 degrees |
| `V20=1` `V21=1` | Lights and Horn on the app's Buttons page (virtual pins 20 and 21) |
| `ST,CFG,200,16,60,300,0,1` | Stepper: steps per rev, microstep, rpm, acceleration rpm/s, invert, hold |
| `ST,RUN,60` `ST,STOP` `ST,MOVE,-45` `ST,GOTO,90` `ST,ZERO` `ST,EN,1` | Stepper commands |
| `PING,12345` | Latency probe. The ESP answers `PONG,12345`. It is not a drive command, so it never keeps the failsafe alive |

| ESP to app | Meaning |
|---|---|
| `A1=23.4` | Analog gauge A1 |
| `D2=1` | Digital gauge D2 |
| `STP,123.45` | Stepper angle |
| `RAD,90,57` | Radar: angle 90, distance 57 cm |
| `PONG,12345` | Answer to `PING,12345`; the app times it for the latency tile |

## Troubleshooting

| Problem | Try |
|---|---|
| `'RafidEspBluetooth link' redeclared as different kind of entity` | Rename the object, for example `RafidEspBluetooth phoneLink("ESP32-CAR")`, and use `app.begin(phoneLink)` |
| `BluetoothSerial.h: No such file`, or "Bluetooth Classic exists only on the original ESP32" | The selected board has no Bluetooth Classic (S3, C3, C6). Use `rafidespapp_auto.h`, `RafidEspBLE` or `RafidEspWiFi` |
| ESP32 will not boot after wiring something | A strapping pin is being pulled the wrong way (GPIO12 on the DevKit is the usual one). Use the pins in `rafidespapp_pins.h` |
| Sketch too big with Bluetooth | Tools > Partition Scheme > Huge APP |
| The car runs a moment after I let go | That is the deceleration. Lower it in the app (Drive tuning sheet) or call `setDecel(100)` |
| The car stops by itself while driving | The app is not sending, so the failsafe cut in after 600 ms. Check the link; raise `setFailsafeMs()` if your link is slow |
| Stepper is slow or noisy | Keep `loop()` fast (no `delay()`), lower the microstep, or lower the rpm in the app |
| Gauges show nothing | Set the gauge to the same pin you send, for example the A1 gauge for `sendAnalog(1, ...)` |
| Wi-Fi: the app cannot connect | Join the ESP's network on the phone first, then use `ws://192.168.4.1:81` |
| BLE: commands ignored | Every command must end with a newline |

## How it was tested

The core logic (parser, ramp timing, failsafe, stepper step counts and timing, and every example sketch on each board) is tested on a PC against a simulated Arduino clock, with stand-ins for the ESP32 Bluetooth, BLE, Wi-Fi and servo libraries. Run them with `sh extras/tests/run_tests.sh`.

On every push, GitHub Actions also compiles the examples against the real Espressif core (2.0.17, 3.3.13 and the latest 4.x) for the ESP32, ESP32-S3 and ESP32-C3, and runs `arduino-lint` with the Library Manager rules. It has not been tried on every board, so if something fails on yours, please report the exact error message, the board and the core version.

## Publishing (for the maintainer)

This repository is already laid out as an Arduino library: `library.properties`, `src/` and `examples/` are at the top level, and `url=` points here.

1. Create a release (tag) named `1.0.0`, the same as `version=` in `library.properties`. The workflows attach `RafidEspApp.zip` and the APK to it. Raise both numbers for every new release.
2. To list the library in the Arduino IDE's Library Manager, fork `arduino/library-registry`, add `https://github.com/muztubarafidhstu/espapp` as one new line in `repositories.txt`, and open a pull request. A bot checks the library and comments if anything needs fixing.

Until it is listed, anyone can install it with **Sketch > Include Library > Add .ZIP Library** using `RafidEspApp.zip` from the release.

## Contact

Rafid, R&D Engineer. WhatsApp: [01717619164](https://wa.me/8801717619164)

MIT licence, see `LICENSE`.
