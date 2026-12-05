window.BOARDS = {
 "roles": [
  {
   "key": "LEFT_PWM",
   "label": "Left motor PWM",
   "group": "drive"
  },
  {
   "key": "LEFT_IN1",
   "label": "Left motor IN1",
   "group": "drive"
  },
  {
   "key": "LEFT_IN2",
   "label": "Left motor IN2",
   "group": "drive"
  },
  {
   "key": "RIGHT_PWM",
   "label": "Right motor PWM",
   "group": "drive"
  },
  {
   "key": "RIGHT_IN1",
   "label": "Right motor IN1",
   "group": "drive"
  },
  {
   "key": "RIGHT_IN2",
   "label": "Right motor IN2",
   "group": "drive"
  },
  {
   "key": "STEP",
   "label": "Stepper STEP",
   "group": "stepper"
  },
  {
   "key": "DIR",
   "label": "Stepper DIR",
   "group": "stepper"
  },
  {
   "key": "EN",
   "label": "Stepper EN (optional, -1 = none)",
   "group": "stepper"
  },
  {
   "key": "SERVO1",
   "label": "Servo 1 (base)",
   "group": "servo"
  },
  {
   "key": "SERVO2",
   "label": "Servo 2",
   "group": "servo"
  },
  {
   "key": "SERVO3",
   "label": "Servo 3",
   "group": "servo"
  },
  {
   "key": "SERVO4",
   "label": "Servo 4",
   "group": "servo"
  },
  {
   "key": "RADAR_TRIG",
   "label": "Ultrasonic TRIG",
   "group": "radar"
  },
  {
   "key": "RADAR_ECHO",
   "label": "Ultrasonic ECHO (3.3 V only)",
   "group": "radar"
  },
  {
   "key": "SWITCH1",
   "label": "Switch 1 output",
   "group": "io"
  },
  {
   "key": "SWITCH2",
   "label": "Switch 2 output",
   "group": "io"
  },
  {
   "key": "SWITCH3",
   "label": "Switch 3 output (active low)",
   "group": "io"
  },
  {
   "key": "BUTTON",
   "label": "Button input",
   "group": "io"
  },
  {
   "key": "SENSOR",
   "label": "Analog sensor input",
   "group": "io"
  }
 ],
 "boards": {
  "esp32": {
   "title": "ESP32 DevKit (30-pin)",
   "chip": "ESP32",
   "classic": true,
   "pins": {
    "LEFT_PWM": 25,
    "LEFT_IN1": 26,
    "LEFT_IN2": 27,
    "RIGHT_PWM": 32,
    "RIGHT_IN1": 33,
    "RIGHT_IN2": 23,
    "STEP": 18,
    "DIR": 19,
    "EN": 21,
    "SERVO1": 13,
    "SERVO2": 14,
    "SERVO3": 16,
    "SERVO4": 17,
    "RADAR_TRIG": 22,
    "RADAR_ECHO": 34,
    "SWITCH1": 22,
    "SWITCH2": 4,
    "SWITCH3": 16,
    "BUTTON": 35,
    "SENSOR": 34
   },
   "avoid": [
    "GPIO6-11: connected to the flash, never use",
    "GPIO12 (and 0, 2, 5, 15): boot pins. GPIO12 pulled high at power-up can stop the board from booting",
    "GPIO34, 35, 36, 39: input only, no pull-ups",
    "GPIO1 and 3: the USB serial port"
   ],
   "notes": "Original ESP32: Bluetooth Classic, BLE and Wi-Fi all work."
  },
  "s3": {
   "title": "ESP32-S3",
   "chip": "ESP32-S3",
   "classic": false,
   "pins": {
    "LEFT_PWM": 4,
    "LEFT_IN1": 5,
    "LEFT_IN2": 6,
    "RIGHT_PWM": 7,
    "RIGHT_IN1": 15,
    "RIGHT_IN2": 16,
    "STEP": 17,
    "DIR": 18,
    "EN": 8,
    "SERVO1": 9,
    "SERVO2": 10,
    "SERVO3": 11,
    "SERVO4": 12,
    "RADAR_TRIG": 21,
    "RADAR_ECHO": 47,
    "SWITCH1": 13,
    "SWITCH2": 14,
    "SWITCH3": 38,
    "BUTTON": 2,
    "SENSOR": 1
   },
   "avoid": [
    "GPIO26-32: flash and PSRAM, never use",
    "GPIO33-37: also taken when the module has octal PSRAM (R8 modules)",
    "GPIO19 and 20: USB",
    "GPIO0, 3, 45, 46: boot (strapping) pins",
    "GPIO43 and 44: the serial port (TX, RX)"
   ],
   "notes": "No Bluetooth Classic. Use BLE or Wi-Fi."
  },
  "c3": {
   "title": "ESP32-C3",
   "chip": "ESP32-C3",
   "classic": false,
   "pins": {
    "LEFT_PWM": 0,
    "LEFT_IN1": 1,
    "LEFT_IN2": 3,
    "RIGHT_PWM": 4,
    "RIGHT_IN1": 5,
    "RIGHT_IN2": 6,
    "STEP": 7,
    "DIR": 10,
    "EN": -1,
    "SERVO1": 0,
    "SERVO2": 1,
    "SERVO3": 3,
    "SERVO4": 4,
    "RADAR_TRIG": 5,
    "RADAR_ECHO": 6,
    "SWITCH1": 5,
    "SWITCH2": 6,
    "SWITCH3": 7,
    "BUTTON": 3,
    "SENSOR": 4
   },
   "avoid": [
    "GPIO12-17: flash, not available",
    "GPIO2, 8, 9: boot (strapping) pins; GPIO8 drives the on-board LED on some boards",
    "GPIO18 and 19: USB",
    "GPIO20 and 21: the serial port (RX, TX)"
   ],
   "notes": "No Bluetooth Classic. Only about 8 free pins, so use one feature at a time (the AllInOne example needs more)."
  }
 }
};
