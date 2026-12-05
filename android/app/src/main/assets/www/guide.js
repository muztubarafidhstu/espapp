window.GUIDE = (function () {
    const H = (t) => ({ k: 'h', t: t });
    const P = (t) => ({ k: 'p', t: t });
    const N = (t) => ({ k: 'note', t: t });
    const L = (items) => ({ k: 'list', items: items, ordered: false });
    const O = (items) => ({ k: 'list', items: items, ordered: true });
    const C = (t) => ({ k: 'code', t: t });
    const K = (rows) => ({ k: 'kv', rows: rows });
    const Q = (rows) => ({ k: 'qa', rows: rows });
    return [
      {
        id: 'start', title: `Quick start`, sub: `Five steps from zero to driving`,
        blocks: [
          P(`ESP Control is a remote for an ESP32 board. Every tap, drag and slider move becomes one short line of text, and your ESP reads it and acts on it. The Arduino library RafidEspApp does the reading for you.`),
          O([
            `Install the library: in the Arduino IDE choose Sketch > Include Library > Add .ZIP Library and pick RafidEspApp.zip.`,
            `Open File > Examples > RafidEspApp > RcCarBluetooth (or RcCarWiFi, RcCarBLE).`,
            `Pick your board in the Arduino IDE (ESP32 Dev Module, ESP32S3 Dev Module or ESP32C3 Dev Module). The example pins already match that board. Settings > Board in this app shows them. Change them if your wiring is different, then upload.`,
            `In this app tap the connection chip at the top, choose your ESP and tap Connect.`,
            `Open Buttons and hold a button. The car speeds up by your ACC setting and slows down by your DEC setting.`
          ]),
          H(`The smallest sketch`),
          C(`#include <rafidespapp.h>
#include <rafidespapp_bluetooth.h>

RafidEspBluetooth phoneLink("ESP32-CAR");
RafidEspApp app;

void drive(int left, int right) {
  // left and right are -100 to 100
  // send them to your motor driver
}

void setup() {
  app.onDrive(drive);
  app.begin(phoneLink);
}

void loop() { app.update(); }`),
          N(`Bluetooth Classic works on the original ESP32 (the DevKit) only. On an S3 or C3 use BLE or Wi-Fi. rafidespapp_auto.h picks the right one for you (see Connecting).`)
        ]
      },
      {
        id: 'connect', title: `Connecting`, sub: `Bluetooth, BLE and Wi-Fi`,
        blocks: [
          P(`The app talks to the ESP over one link. The commands are the same on all three, so pick the link your board supports.`),
          K([
            [`Bluetooth Classic`, `Original ESP32 (DevKit) only, not S3 or C3. ESP side: rafidespapp_bluetooth.h and RafidEspBluetooth phoneLink("ESP32-CAR"). App: connection chip, Bluetooth, tap the name. If the app does not list it, pair it in Android Bluetooth settings first.`],
            [`Bluetooth LE`, `Any ESP32 with BLE. ESP side: rafidespapp_ble.h and RafidEspBLE phoneLink("ESP32-CAR"). App: connection chip, Bluetooth (BLE), tap the name.`],
            [`Wi-Fi`, `Any ESP32. ESP side: rafidespapp_wifi.h and RafidEspWiFi phoneLink("ESP32-CAR AP", "12345678"). Join that Wi-Fi network on the phone, then connect to ws://192.168.4.1:81.`]
          ]),
          H(`Which link for which board`),
          K([
            [`ESP32 DevKit 30-pin`, `Bluetooth Classic, BLE and Wi-Fi all work.`],
            [`ESP32-S3`, `BLE and Wi-Fi. No Bluetooth Classic.`],
            [`ESP32-C3`, `BLE and Wi-Fi. No Bluetooth Classic.`]
          ]),
          P(`In this app open Settings > Board, pick your board and the link buttons that do not work on it switch off by themselves. Then tap the connection chip at the top.`),
          C(`#include <rafidespapp.h>
#include <rafidespapp_auto.h>   // Classic on the DevKit, BLE on S3 and C3

RafidEspAuto phoneLink("ESP32-CAR");
RafidEspApp app;`),
          P(`To force a link, add one line before the includes: #define RAFIDESPAPP_LINK_BLE or #define RAFIDESPAPP_LINK_WIFI.`),
          H(`Wi-Fi tips`),
          L([
            `The Wi-Fi password must be 8 characters or longer. Leave it out for an open network.`,
            `Android may leave a Wi-Fi network that has no internet. Choose to keep the connection when it asks.`,
            `To join your router instead, add true: RafidEspWiFi phoneLink("MyRouter", "password", true). The address is printed on Serial.`
          ]),
          H(`BLE tip`),
          P(`Every command must end with a newline. The app sends it, and the library needs it because the phone may split a long line into 20 byte pieces.`)
        ]
      },
      {
        id: 'pages', title: `Using each page`, sub: `What every screen does`,
        blocks: [
          P(`The strip at the top of every page shows the signal strength in dBm and the latency in ms. The chip at the top connects to your ESP, and the gear opens this Settings page.`),
          K([
            [`Buttons`, `Hold F, B, L or R. While a button is held the app repeats its command about every 100 ms. The ACC and DEC chip opens Drive tuning.`],
            [`Lights and Horn`, `On the Buttons page. Lights send V21=1 or V21=0. Horn sends V22=1 while you hold it and V22=0 when you let go. In your sketch: app.mapSwitch(21, LED_GPIO) or use onVirtual().`],
            [`Joystick`, `Drag the stick: x is steering and y is throttle, both -100 to 100. Letting go sends 0,0.`],
            [`Drive tuning`, `ACC is how fast the motors speed up and DEC how fast they slow down, 0 to 100. 0 takes about 4 s from zero to full, 100 about 0.2 s. Presets: Soft, Normal, Sport, Instant.`],
            [`Dashboard`, `Pick a virtual pin for each gauge (D1 to D5 digital, A1 to A4 analog), type any name, set the min and max, and choose how many gauges to show.`],
            [`Switches`, `Choose how many switches and sliders to show, name them and set each virtual pin number. Switches send 0 or 1, sliders 0 to 100.`],
            [`Servo arm`, `Set how many servos you have. Servo 1 is the base. Each slider sends an angle from 0 to 180.`],
            [`Radar`, `Shows the sweep from an ultrasonic sensor. The ESP sends the angle and the distance in cm. 0 degrees is to the right and 90 degrees is straight up, so a 0 to 180 degree servo sweeps the top half.`],
            [`Stepper`, `Jog clockwise or counter-clockwise, move by degrees, go to an angle, zero the position and switch the motor on or off. You can change steps per revolution, microstep, speed, acceleration, invert and hold torque.`]
          ]),
          H(`App settings`),
          P(`Send rate sets how often a held command repeats: 5, 10 or 20 times a second. Line ending chooses LF or CR+LF, and the library accepts both.`)
        ]
      },
      {
        id: 'commands', title: `Command reference`, sub: `Every line the app sends`,
        blocks: [
          P(`One line per action, ending in a newline. Commands are case-sensitive and contain no spaces. The library drops any line of 64 characters or more.`),
          K([
            [`F,60   B,60`, `Drive forward or back at 60 percent (0 to 100)`],
            [`L,60   R,60`, `Spin left or right`],
            [`S,0`, `Stop. The car slows by the DEC setting`],
            [`J,40,-80`, `Joystick x and y, -100 to 100`],
            [`ACC,60`, `Acceleration, 0 to 100`],
            [`DEC,50`, `Deceleration, 0 to 100`],
            [`V3=1`, `Switch on virtual pin 3 (0 or 1)`],
            [`V12=60`, `Slider on virtual pin 12 (0 to 100)`],
            [`S2=120`, `Servo 2 to 120 degrees (0 to 180)`],
            [`ST,CFG,200,16,60,300,0,1`, `Stepper settings: steps per revolution, microstep, rpm, acceleration in rpm per second, invert, hold torque`],
            [`ST,RUN,60`, `Run continuously at 60 rpm. A negative speed turns counter-clockwise`],
            [`ST,STOP`, `Decelerate to a stop`],
            [`ST,MOVE,90`, `Turn 90 degrees from here. Negative is counter-clockwise`],
            [`ST,GOTO,180`, `Turn to an absolute angle`],
            [`ST,ZERO`, `The current position becomes 0 degrees`],
            [`ST,EN,1`, `Energise (1) or release (0) the motor driver`],
            [`PING,123456`, `Latency check. The app sends it about every 2 seconds and the library answers PONG,123456 by itself. You do not need any code for it.`]
          ]),
          N(`Writing your own parser? Test ACC, DEC and ST, before the single letters, so S,0 is never mixed up with ST,STOP or a servo line.`)
        ]
      },
      {
        id: 'fromesp', title: `Data from the ESP`, sub: `Dashboard, radar and stepper angle`,
        blocks: [
          P(`The ESP sends one text line per value, ending in a newline. The dashboard matches each line to the gauge set to that pin and places the value between the min and max you set.`),
          K([
            [`A1=23.4`, `Analog value for the gauge set to A1 (A1 to A4)`],
            [`D2=1`, `Digital value, 0 or 1, for the gauge set to D2 (D1 to D5)`],
            [`STP,123.45`, `Stepper angle in degrees, for the dial`],
            [`RAD,90,57`, `Radar reading: angle 90 degrees, distance 57 cm`],
            [`PONG,123456`, `The answer to PING. The library sends it, and the app uses it for the Latency tile`]
          ]),
          H(`With the library`),
          C(`app.sendAnalog(1, 23.4);   // A1=23.4
app.sendDigital(2, true);   // D2=1
app.sendRadar(90, 57);      // RAD,90,57`),
          P(`The library sends the stepper angle for you. Send 2 to 10 lines a second at most. RafidEspEvery keeps a steady rate:`),
          C(`RafidEspEvery every500ms(500);

void loop() {
  app.update();
  if (every500ms.ready()) {
    app.sendAnalog(1, temperature);
  }
}`)
        ]
      },
      {
        id: 'library', title: `Arduino library`, sub: `RafidEspApp: install and use`,
        blocks: [
          H(`Install`),
          O([
            `Arduino IDE: Sketch > Include Library > Add .ZIP Library, then pick RafidEspApp.zip. Do not unzip it first.`,
            `You need the esp32 board package by Espressif, version 2.x, 3.x or 4.x.`,
            `Extra libraries only if you use them: WebSockets by Markus Sattler (Wi-Fi link) and ESP32Servo by Kevin Harrington (servo and radar examples).`
          ]),
          H(`Include and choose a link`),
          C(`#include <rafidespapp.h>

// easiest: picks Classic on the DevKit, BLE on S3 and C3
#include <rafidespapp_auto.h>
// RafidEspAuto phoneLink("ESP32-CAR");

// or choose yourself, ONE of these:
#include <rafidespapp_bluetooth.h>
// RafidEspBluetooth phoneLink("ESP32-CAR");
#include <rafidespapp_ble.h>
// RafidEspBLE phoneLink("ESP32-CAR");
#include <rafidespapp_wifi.h>
// RafidEspWiFi phoneLink("ESP32-CAR AP", "12345678");

RafidEspApp app;`),
          H(`Setup and loop`),
          K([
            [`app.begin(phoneLink)`, `Starts the link. Call once in setup(). Returns false if the link could not start.`],
            [`app.update()`, `Call in loop() as often as you can. Avoid long delay() calls.`]
          ]),
          H(`When the app sends something`),
          K([
            [`onDrive(f)`, `void f(int left, int right). Values are -100 to 100 after the ACC and DEC ramp, about 50 times a second.`],
            [`onVirtual(f)`, `void f(int vpin, int value). A switch (0 or 1) or a slider (0 to 100).`],
            [`onServo(f)`, `void f(int servo, int angle). Servo 1 and up, angle 0 to 180.`],
            [`onUnknown(f)`, `void f(const char* line). For your own commands.`],
            [`onTimeout(f)`, `Called once when no command arrived for the failsafe time.`],
            [`onResume(f)`, `Called once when commands start again.`],
            [`mapSwitch(1, 16)`, `Virtual pin 1 switches GPIO 16 by itself. Add false as a third argument for an active-low relay board.`],
            [`value(12)`, `The last value received for virtual pin 12.`]
          ]),
          H(`Drive`),
          K([
            [`setAccel(60)  setDecel(50)`, `Starting values, 0 to 100. The app changes them when you move its sliders.`],
            [`setFailsafeMs(600)`, `Stop if no command arrives for this long. 0 turns it off.`],
            [`stopDrive()`, `Set the target speed to zero now.`],
            [`enableRamp(false)`, `Skip the ramp and use the requested speed at once.`]
          ]),
          H(`Send to the app`),
          K([
            [`sendAnalog(n, value)`, `Dashboard gauge A1 to A4.`],
            [`sendDigital(n, bool)`, `Dashboard gauge D1 to D5.`],
            [`sendRadar(angle, cm)`, `Radar page.`],
            [`sendLine("text")`, `Any line, for your own use.`]
          ]),
          H(`Stepper`),
          K([
            [`stepperBegin(step, dir, en)`, `Set the pins. The enable pin is optional and active low.`],
            [`stepperConfig(200, 16, 60, 300)`, `Steps per revolution, microstep, rpm, acceleration in rpm per second. The Stepper page can change them later.`],
            [`stepperGoto(deg)`, `Go to an absolute angle.`],
            [`stepperMove(deg)`, `Move from here. Negative is counter-clockwise.`],
            [`stepperRun(rpm)`, `Run until stopped.`],
            [`stepperStop()  stepperZero()`, `Decelerate to a stop. Make the current position 0 degrees.`],
            [`stepperAngle()  stepperBusy()`, `Current angle in degrees. True while moving.`]
          ]),
          N(`The stepper pulses are made in software from update(), so keep loop() fast and do not use delay() while the motor moves.`),
          H(`Motor driver helper`),
          C(`#include <rafidespapp_motor.h>
RafidEspMotor left, right;

left.begin(25, 26, 27);      // PWM, IN1, IN2
right.beginPwmDir(14, 12);   // PWM, DIR
left.set(60);                // -100 to 100`),
          H(`Other boards`),
          P(`You do not need the library. Any board that can read a line of text can be the receiver: split the line on commas, test the first characters and act. The Command reference topic lists every line.`)
        ]
      },
      {
        id: 'examples', title: `Examples`, sub: `Copy, paste and change the pins`,
        blocks: [
          P(`These come with the library: File > Examples > RafidEspApp in the Arduino IDE.`),
          K([
            [`RcCarBluetooth`, `RC car with buttons, joystick, acceleration and deceleration`],
            [`RcCarWiFi`, `The same car over Wi-Fi`],
            [`RcCarBLE`, `The same car over BLE`],
            [`DashboardAndSwitches`, `Switches to GPIOs, a slider, live gauges A1 and D2`],
            [`ServoArm`, `Four-servo arm`],
            [`StepperControl`, `The Stepper page`],
            [`RadarServo`, `Ultrasonic sensor on a servo, 0 to 180 degrees`],
            [`RadarStepper360`, `Ultrasonic sensor on a stepper, full 360 degrees`],
            [`AllInOne`, `Everything together, to copy parts from`]
          ]),
          H(`Dashboard and switches`),
          C(`#include <rafidespapp.h>
#include <rafidespapp_auto.h>

RafidEspAuto phoneLink("ESP32-CAR");
RafidEspApp app;
RafidEspEvery every500ms(500);

void onVirtual(int vpin, int value) {
  if (vpin == 12) Serial.println(value);   // slider, 0 to 100
}

void setup() {
  Serial.begin(115200);
  pinMode(RAFIDESPAPP_PIN_BUTTON, INPUT_PULLUP);
  app.mapSwitch(1, RAFIDESPAPP_PIN_SWITCH1);   // switch 1 -> its GPIO
  app.mapSwitch(2, RAFIDESPAPP_PIN_SWITCH2);
  app.onVirtual(onVirtual);
  app.begin(phoneLink);
}

void loop() {
  app.update();
  if (every500ms.ready()) {
    app.sendAnalog(1, analogRead(RAFIDESPAPP_PIN_SENSOR) * 100.0f / 4095.0f);
    app.sendDigital(2, digitalRead(RAFIDESPAPP_PIN_BUTTON) == LOW);
  }
}`),
          H(`Servo arm`),
          C(`#include <ESP32Servo.h>
#include <rafidespapp.h>
#include <rafidespapp_auto.h>

RafidEspAuto phoneLink("ESP32-ARM");
RafidEspApp app;
const int PINS[4] = {RAFIDESPAPP_PIN_SERVO1, RAFIDESPAPP_PIN_SERVO2,
                     RAFIDESPAPP_PIN_SERVO3, RAFIDESPAPP_PIN_SERVO4};   // base first
Servo servos[4];

void onServo(int n, int angle) {
  if (n >= 1 && n <= 4) servos[n - 1].write(angle);
}

void setup() {
  for (int i = 0; i < 4; i++) {
    servos[i].attach(PINS[i]);
    servos[i].write(90);
  }
  app.onServo(onServo);
  app.begin(phoneLink);
}

void loop() { app.update(); }`),
          H(`Stepper`),
          C(`#include <rafidespapp.h>
#include <rafidespapp_bluetooth.h>

RafidEspBluetooth phoneLink("ESP32-STEPPER");
RafidEspApp app;

void setup() {
  app.stepperBegin(26, 27, 14);          // STEP, DIR, EN
  app.stepperConfig(200, 16, 60, 300);   // steps/rev, microstep, rpm, rpm per s
  app.begin(phoneLink);
}

void loop() { app.update(); }`),
          H(`Radar on a servo`),
          C(`#include <ESP32Servo.h>
#include <rafidespapp.h>
#include <rafidespapp_bluetooth.h>

RafidEspBluetooth phoneLink("ESP32-RADAR");
RafidEspApp app;
RafidEspEvery everyStep(40);
Servo servo;
const int TRIG = 12, ECHO = 33;

int readCm() {
  digitalWrite(TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH, 25000);
  return us ? (int)(us * 0.0343f / 2) : 0;
}

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  servo.attach(13);
  app.begin(phoneLink);
}

void loop() {
  app.update();
  static int angle = 0, dir = 2;
  if (everyStep.ready()) {
    servo.write(angle);
    app.sendRadar(angle, readCm());
    angle += dir;
    if (angle >= 180 || angle <= 0) dir = -dir;
  }
}`),
          N(`For a full 360 degree radar, put the sensor on a stepper instead. The RadarStepper360 example does this.`)
        ]
      },
      {
        id: 'wiring', title: `Wiring and power`, sub: `Pins, drivers and supplies`,
        blocks: [
          K([
            [`Pins`, `Settings > Board lists the pins the examples use for the board you picked, and the pins to avoid. The same table is in rafidespapp_pins.h. Features share pins, so use one feature at a time unless an example says otherwise. The C3 has only about 8 free pins.`],
            [`DC motors`, `Use a driver such as an L298N or TB6612. Wire left PWM, IN1, IN2 and right PWM, IN1, IN2 to the pins shown in Settings > Board. If a motor runs the wrong way, add true: left.begin(PWM, IN1, IN2, true).`],
            [`Stepper`, `A4988, DRV8825 or TB6600: STEP, DIR and EN (optional) to the pins shown in Settings > Board. The microstep in the app must match the MS pins on the driver, because the driver does the microstepping. Set the driver current limit for your motor.`],
            [`Steps per revolution`, `200 for a 1.8 degree motor, 400 for a 0.9 degree motor.`],
            [`Servos`, `Power them from their own 5 V supply, not from the ESP. Join the grounds.`],
            [`Ultrasonic sensor`, `HC-SR04: TRIG and ECHO to the pins shown in Settings > Board. ECHO gives 5 V, so use a voltage divider. ESP32 pins are 3.3 V only.`],
            [`Boot pins`, `On the DevKit never use GPIO 6 to 11 (flash). Avoid GPIO 12 (a high level at power-up can stop the board starting), and 0, 2, 5, 15. Pins 34, 35, 36 and 39 are input only.`],
            [`Power`, `Run motors and steppers from their own supply and join all grounds. A motor starting on the ESP's own 5 V rail is the usual cause of random resets.`]
          ])
        ]
      },
      {
        id: 'safety', title: `Safety and failsafe`, sub: `Read this before you drive`,
        blocks: [
          L([
            `Failsafe: if no command arrives for 600 ms while the car is still being driven, the library sets the car to zero and brakes at the fastest rate, whatever the DEC setting is. A continuous stepper run stops too.`,
            `Keep the app sending: while a control is held it repeats its command about every 100 ms, and that stream is what keeps the car alive.`,
            `First tests: lift the wheels off the ground, or run the motors with no load, until you have checked every direction and every stop.`,
            `Open access: give the Wi-Fi network a password of 8 or more characters before real use. Anyone near can try to pair over Bluetooth.`,
            `A phone app is not an emergency stop. Put a physical power switch in the motor supply.`
          ])
        ]
      },
      {
        id: 'trouble', title: `Troubleshooting`, sub: `Problem and fix`,
        blocks: [
          Q([
            [`Compile error: BluetoothSerial.h not found`, `Your board has no Bluetooth Classic (S3 or C3). Use rafidespapp_auto.h, or rafidespapp_ble.h or rafidespapp_wifi.h.`],
            [`Sketch too big with Bluetooth`, `Tools > Partition Scheme > Huge APP.`],
            [`App does not find the ESP over Bluetooth`, `Check the device name in the sketch, and pair the ESP in Android Bluetooth settings first.`],
            [`Latency shows a dash`, `The ESP did not answer PING. Update the library to 1.0.0 or newer and make sure app.update() runs often.`],
            [`Signal shows a dash`, `Bluetooth Classic cannot report signal strength. BLE and Wi-Fi can.`],
            [`Wi-Fi connects but nothing moves`, `Join the ESP's network first, keep it when Android asks, then connect to ws://192.168.4.1:81.`],
            [`BLE commands are ignored`, `Every command must end with a newline.`],
            [`Car is slow to speed up or stop`, `ACC or DEC is low. Raise them in Drive tuning, or pick Sport or Instant.`],
            [`Car stops by itself while driving`, `No command arrived for 600 ms. Check the link, or change the time with app.setFailsafeMs().`],
            [`Dashboard gauge stays empty`, `The gauge pin must match the pin you send: the A1 gauge needs sendAnalog(1, ...). Each line needs a newline.`],
            [`Stepper hums but does not turn`, `Speed or acceleration is too high, or the driver current is too low. Lower them in the app.`],
            [`Stepper angle is wrong by a fixed factor`, `Steps per revolution or microstep in the app does not match the driver.`],
            [`Stepper does nothing at all`, `The Motor switch is off in the app, or EN is wired wrong. The library drives EN low to enable.`],
            [`Stepper is rough at high speed`, `The pulses come from software. Keep loop() fast and avoid delay().`],
            [`I have a 28BYJ-48 with a ULN2003 board`, `The built-in stepper needs a STEP and DIR driver (A4988, DRV8825, TB6600). Use another stepper library for ULN2003.`],
            [`Servo jitters`, `Weak supply or no common ground. Give it its own 5 V supply.`],
            [`Random resets when the motors start`, `Power the motors from their own supply and join the grounds.`]
          ])
        ]
      },
      {
        id: 'about', title: `About`, sub: `Version, credits and contact`,
        blocks: [
          K([
            [`App`, `ESP Control 1.0.0 for Android`],
            [`Library`, `RafidEspApp 1.0.0, header rafidespapp.h`],
            [`Made by`, `Rafid, 01717619164`]
          ]),
          P(`To report a problem, send the exact error message, your board and the esp32 core version on WhatsApp. The button is at the top of Settings.`)
        ]
      }
    ];
})();
