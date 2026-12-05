#include "rafidespapp.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------
static inline int clampi(int v, int lo, int hi) { return v < lo ? lo : (v > hi ? hi : v); }
static inline bool isDig(char c) { return c >= '0' && c <= '9'; }

// percent of full power per millisecond for an ACC/DEC setting of 0..100
// 0 = about 4 s from 0 to 100 percent, 100 = about 0.2 s (same scale as the app)
static float pctPerMs(int setting) {
  setting = clampi(setting, 0, 100);
  float secs = 0.2f + (100 - setting) / 100.0f * 3.8f;
  return 100.0f / (secs * 1000.0f);
}

// move cur toward target; "up" applies when speeding up, "down" when slowing down
static float rampTo(float cur, float target, float up, float down) {
  if (target > cur) return fminf(target, cur + (cur >= 0 ? up : down));
  if (target < cur) return fmaxf(target, cur - (cur <= 0 ? up : down));
  return cur;
}

// n-th comma separated number in args (0 based); 0 if missing
static float nthNumber(const char* args, int n) {
  const char* p = args;
  for (int i = 0; i < n; i++) {
    p = strchr(p, ',');
    if (!p) return 0;
    p++;
  }
  return (float)atof(p);
}

// ---------------------------------------------------------------------------
// setup and loop
// ---------------------------------------------------------------------------
RafidEspApp::RafidEspApp() {}

bool RafidEspApp::begin(RafidEspLink& link) {
  link_ = &link;
  lastTick_ = millis();
  st_.lastUs = micros();
  return link_->begin();
}

void RafidEspApp::update() {
  unsigned long nowMs = millis();
  unsigned long nowUs = micros();

  if (link_) {
    char line[RafidEspLineQueue::LEN];
    int guard = 32;                                  // lines handled per call, so a flood cannot block the loop
    while (guard-- > 0 && link_->readLine(line, sizeof(line))) handleLine(line);
  }

  checkFailsafe(nowMs);
  driveTick(nowMs);
  stepperUpdate(nowUs);
  stepperSendAngle(nowMs);
}

unsigned long RafidEspApp::commandAgeMs() const {
  if (!haveCmd_) return 0xFFFFFFFFUL;
  return millis() - lastCmd_;
}

// ---------------------------------------------------------------------------
// reading lines from the app
// ---------------------------------------------------------------------------
void RafidEspApp::noteCommand() {
  lastCmd_ = millis();
  haveCmd_ = true;
  hardBrake_ = false;
  if (timedOut_) {
    timedOut_ = false;
    if (resumeCb_) resumeCb_();
  }
}

void RafidEspApp::handleLine(const char* line) {
  if (!line) return;
  char s[RafidEspLineQueue::LEN];
  size_t n = 0;
  while (*line == ' ' || *line == '\t') line++;
  while (*line && n < sizeof(s) - 1) s[n++] = *line++;
  while (n > 0 && (s[n - 1] == ' ' || s[n - 1] == '\t' || s[n - 1] == '\r' || s[n - 1] == '\n')) n--;
  s[n] = 0;
  if (n < 2) return;

  // Latency probe from the app: PING,<token> is answered with PONG,<token>. It is not a drive command,
  // so it must not reset the failsafe timer (an idle app keeps pinging while the car is stopped).
  if (strncmp(s, "PING,", 5) == 0) {
    char b[40];
    snprintf(b, sizeof(b), "PONG,%s", s + 5);
    sendLine(b);
    return;
  }

  noteCommand();
  char c = s[0];

  // longer prefixes first, then the single letters
  if (strncmp(s, "ST,", 3) == 0) { stepperCommand(s + 3); return; }
  if (strncmp(s, "ACC,", 4) == 0) { accel_ = clampi(atoi(s + 4), 0, 100); return; }
  if (strncmp(s, "DEC,", 4) == 0) { decel_ = clampi(atoi(s + 4), 0, 100); return; }

  if ((c == 'F' || c == 'B' || c == 'L' || c == 'R') && s[1] == ',') {      // F,60
    driveButtons(c, atoi(s + 2));
    return;
  }
  if (c == 'S' && s[1] == ',') {                                            // S,0 = stop
    tgtL_ = 0; tgtR_ = 0;
    return;
  }
  if (c == 'J' && s[1] == ',') {                                            // J,40,-80
    const char* comma = strchr(s + 2, ',');
    if (comma) { driveJoystick(atoi(s + 2), atoi(comma + 1)); return; }
  }
  if ((c == 'V' || c == 'S') && isDig(s[1])) {                              // V3=1  V12=60  S2=120
    const char* eq = strchr(s, '=');
    if (eq) {
      int id = atoi(s + 1);
      int val = atoi(eq + 1);
      if (c == 'V') virtualCommand(id, val);
      else if (servoCb_) servoCb_(id, clampi(val, 0, 180));
      return;
    }
  }
  if (unknownCb_) unknownCb_(s);
}

void RafidEspApp::driveButtons(char dir, int power) {
  power = clampi(power, 0, 100);
  switch (dir) {
    case 'F': tgtL_ =  power; tgtR_ =  power; break;
    case 'B': tgtL_ = -power; tgtR_ = -power; break;
    case 'L': tgtL_ = -power; tgtR_ =  power; break;
    case 'R': tgtL_ =  power; tgtR_ = -power; break;
    default:  tgtL_ = 0;      tgtR_ = 0;      break;
  }
}

void RafidEspApp::driveJoystick(int x, int y) {
  tgtL_ = clampi(y + x, -100, 100);
  tgtR_ = clampi(y - x, -100, 100);
}

void RafidEspApp::virtualCommand(int vpin, int value) {
  bool known = false;
  for (uint8_t i = 0; i < nvals_; i++) {
    if (vals_[i].pin == vpin) { vals_[i].value = (int16_t)value; known = true; break; }
  }
  if (!known && nvals_ < sizeof(vals_) / sizeof(vals_[0])) {
    vals_[nvals_].pin = (int16_t)vpin;
    vals_[nvals_].value = (int16_t)value;
    nvals_++;
  }
  for (uint8_t i = 0; i < nsw_; i++) {
    if (sw_[i].vpin == vpin) digitalWrite(sw_[i].gpio, ((value != 0) == sw_[i].activeHigh) ? HIGH : LOW);
  }
  if (virtCb_) virtCb_(vpin, value);
}

bool RafidEspApp::mapSwitch(int vpin, int gpio, bool activeHigh) {
  if (nsw_ >= sizeof(sw_) / sizeof(sw_[0])) return false;
  sw_[nsw_].vpin = (int16_t)vpin;
  sw_[nsw_].gpio = (int16_t)gpio;
  sw_[nsw_].activeHigh = activeHigh;
  nsw_++;
  pinMode(gpio, OUTPUT);
  digitalWrite(gpio, activeHigh ? LOW : HIGH);      // starts off
  return true;
}

int RafidEspApp::value(int vpin) const {
  for (uint8_t i = 0; i < nvals_; i++) if (vals_[i].pin == vpin) return vals_[i].value;
  return 0;
}

// ---------------------------------------------------------------------------
// drive: ramp and failsafe
// ---------------------------------------------------------------------------
void RafidEspApp::setAccel(int percent) { accel_ = clampi(percent, 0, 100); }
void RafidEspApp::setDecel(int percent) { decel_ = clampi(percent, 0, 100); }
void RafidEspApp::enableRamp(bool on) { rampOn_ = on; }
void RafidEspApp::setFailsafeMs(unsigned ms) { failsafeMs_ = ms; }
void RafidEspApp::stopDrive() { tgtL_ = 0; tgtR_ = 0; }

void RafidEspApp::checkFailsafe(unsigned long nowMs) {
  if (!failsafeMs_ || !haveCmd_ || timedOut_) return;
  if ((unsigned long)(nowMs - lastCmd_) <= failsafeMs_) return;

  timedOut_ = true;
  // Only brake hard if the car was still being driven. After a normal Stop the
  // target is already 0 and the soft deceleration keeps running.
  if (tgtL_ != 0 || tgtR_ != 0) {
    tgtL_ = 0; tgtR_ = 0;
    hardBrake_ = true;
  }
  if (st_.present && st_.mode == ST_RUN) stepperStop();   // a held jog button stops when its repeats stop
  if (timeoutCb_) timeoutCb_();
}

void RafidEspApp::driveTick(unsigned long nowMs) {
  unsigned long dt = nowMs - lastTick_;
  if (dt < 20) return;                                  // 50 updates per second
  lastTick_ = nowMs;
  if (dt > 200) dt = 200;

  float up, down;
  if (rampOn_) {
    up = pctPerMs(accel_) * dt;
    down = pctPerMs(hardBrake_ ? 100 : decel_) * dt;
  } else {
    up = down = 1000.0f;
  }
  curL_ = rampTo(curL_, (float)tgtL_, up, down);
  curR_ = rampTo(curR_, (float)tgtR_, up, down);

  int l = (int)lroundf(curL_);
  int r = (int)lroundf(curR_);
  if (l != outL_ || r != outR_) {
    outL_ = l; outR_ = r;
    if (driveCb_) driveCb_(l, r);
  }
}

// ---------------------------------------------------------------------------
// sending values back
// ---------------------------------------------------------------------------
void RafidEspApp::sendLine(const char* line) { if (link_ && line) link_->sendLine(line); }

void RafidEspApp::sendAnalog(uint8_t n, float value, uint8_t decimals) {
  char b[32];
  snprintf(b, sizeof(b), "A%u=%.*f", (unsigned)n, (int)decimals, (double)value);
  sendLine(b);
}

void RafidEspApp::sendDigital(uint8_t n, bool value) {
  char b[16];
  snprintf(b, sizeof(b), "D%u=%d", (unsigned)n, value ? 1 : 0);
  sendLine(b);
}

void RafidEspApp::sendRadar(int angleDeg, int distanceCm) {
  char b[32];
  snprintf(b, sizeof(b), "RAD,%d,%d", angleDeg, distanceCm);
  sendLine(b);
}

// ---------------------------------------------------------------------------
// stepper
// ---------------------------------------------------------------------------
float RafidEspApp::stepsPerRev() const { return (float)st_.spr * (float)st_.micro; }
// Angle maths is done in double and divides by the exact steps per revolution last, so 800 steps
// of 3200 is exactly 90.0 (multiplying by a rounded steps-per-degree gave 89.99999 and (int) read 89).
double RafidEspApp::stepsToDeg(long steps) const { return (double)steps * 360.0 / (double)stepsPerRev(); }
long RafidEspApp::degToSteps(double deg) const { return lround(deg * (double)stepsPerRev() / 360.0); }
float RafidEspApp::stepperAngle() const { return (float)stepsToDeg(st_.pos); }
bool  RafidEspApp::stepperBusy() const { return st_.present && (st_.mode != ST_IDLE); }
void  RafidEspApp::stepperPulseUs(unsigned us) { st_.pulseUs = us < 1 ? 1 : us; }
void  RafidEspApp::stepperTelemetry(bool on) { st_.telemetry = on; }

void RafidEspApp::stepperBegin(int stepPin, int dirPin, int enablePin, bool enableActiveLow) {
  st_.stepPin = stepPin;
  st_.dirPin = dirPin;
  st_.enPin = enablePin;
  st_.enLow = enableActiveLow;
  pinMode(stepPin, OUTPUT);
  digitalWrite(stepPin, LOW);
  pinMode(dirPin, OUTPUT);
  if (enablePin >= 0) pinMode(enablePin, OUTPUT);
  st_.present = true;
  st_.enabled = true;
  st_.lastUs = micros();
  stepperPower(true);
}

void RafidEspApp::stepperConfig(int stepsPerRev, int microstep, float rpm, float accelRpmPerSec,
                                  bool invert, bool holdTorque) {
  // keep the same angle when the steps per revolution change
  double posDeg = stepsToDeg(st_.pos);
  double tgtDeg = stepsToDeg(st_.target);

  st_.spr = stepsPerRev < 1 ? 1 : stepsPerRev;
  st_.micro = microstep < 1 ? 1 : microstep;
  st_.rpm = rpm < 1 ? 1 : rpm;
  st_.accel = accelRpmPerSec < 10 ? 10 : accelRpmPerSec;
  st_.invert = invert;
  st_.hold = holdTorque;
  st_.dirSet = false;                                    // direction level is re-sent before the next step

  st_.pos = degToSteps(posDeg);
  st_.target = degToSteps(tgtDeg);
  if (st_.present && st_.hold && st_.enabled) stepperPower(true);
}

void RafidEspApp::stepperPower(bool on) {
  st_.powered = on;
  if (st_.enPin >= 0) digitalWrite(st_.enPin, (on == st_.enLow) ? LOW : HIGH);
}

void RafidEspApp::stepperGoto(float degrees) {
  if (!st_.present || !st_.enabled) return;
  st_.target = degToSteps(degrees);
  st_.mode = ST_GOTO;                                    // update() returns to idle on arrival
}

void RafidEspApp::stepperMove(float degrees) {
  if (!st_.present || !st_.enabled) return;
  st_.target = st_.pos + degToSteps(degrees);
  st_.mode = ST_GOTO;                                    // update() returns to idle on arrival
}

void RafidEspApp::stepperRun(float rpm) {
  if (!st_.present || !st_.enabled) return;
  if (rpm == 0) { stepperStop(); return; }
  st_.runDir = rpm > 0 ? 1.0f : -1.0f;
  st_.runSps = fabsf(rpm) / 60.0f * stepsPerRev();
  st_.mode = ST_RUN;
}

void RafidEspApp::stepperStop() {
  if (!st_.present) return;
  if (st_.mode != ST_IDLE) st_.mode = ST_STOPPING;
}

void RafidEspApp::stepperZero() {
  if (!st_.present) return;
  st_.pos = 0;
  st_.target = 0;
  st_.v = 0;
  st_.frac = 0;
  st_.mode = ST_IDLE;
}

void RafidEspApp::stepperEnable(bool on) {
  if (!st_.present) return;
  st_.enabled = on;
  if (on) {
    stepperPower(true);
  } else {
    st_.mode = ST_IDLE;
    st_.v = 0;
    st_.frac = 0;
    st_.target = st_.pos;
    stepperPower(false);
  }
}

void RafidEspApp::stepperCommand(const char* args) {
  // args is what follows "ST,":  GOTO,90   MOVE,-45   RUN,60   STOP   ZERO   EN,1   CFG,200,16,40,150,0,1
  const char* comma = strchr(args, ',');
  size_t len = comma ? (size_t)(comma - args) : strlen(args);
  const char* rest = comma ? comma + 1 : "";

  if (len == 3 && strncmp(args, "CFG", 3) == 0) {
    stepperConfig((int)nthNumber(rest, 0), (int)nthNumber(rest, 1), nthNumber(rest, 2),
                  nthNumber(rest, 3), nthNumber(rest, 4) > 0, nthNumber(rest, 5) > 0);
  } else if (len == 2 && strncmp(args, "EN", 2) == 0) {
    stepperEnable(nthNumber(rest, 0) > 0);
  } else if (len == 3 && strncmp(args, "RUN", 3) == 0) {
    stepperRun(nthNumber(rest, 0));
  } else if (len == 4 && strncmp(args, "STOP", 4) == 0) {
    stepperStop();
  } else if (len == 4 && strncmp(args, "MOVE", 4) == 0) {
    stepperMove(nthNumber(rest, 0));
  } else if (len == 4 && strncmp(args, "GOTO", 4) == 0) {
    stepperGoto(nthNumber(rest, 0));
  } else if (len == 4 && strncmp(args, "ZERO", 4) == 0) {
    stepperZero();
  }
}

void RafidEspApp::stepperPulse(int dir, long n) {
  bool level = (dir > 0) != st_.invert;
  if (!st_.dirSet || level != st_.dirLevel) {
    digitalWrite(st_.dirPin, level ? HIGH : LOW);
    st_.dirLevel = level;
    st_.dirSet = true;
    delayMicroseconds(2);
  }
  for (long i = 0; i < n; i++) {
    digitalWrite(st_.stepPin, HIGH);
    delayMicroseconds(st_.pulseUs);
    digitalWrite(st_.stepPin, LOW);
    if (i + 1 < n) delayMicroseconds(st_.pulseUs);
    st_.pos += dir;
  }
}

// Trapezoid motion: speed follows sqrt(2 * acceleration * distance left) down to a stop,
// capped at the top speed, and changes by at most the acceleration each time.
void RafidEspApp::stepperUpdate(unsigned long nowUs) {
  if (!st_.present) return;
  float dt = (float)(unsigned long)(nowUs - st_.lastUs) * 1e-6f;
  st_.lastUs = nowUs;
  if (dt <= 0) return;
  if (dt > 0.05f) dt = 0.05f;                            // after a long pause, do not jump ahead

  if (!st_.enabled) { st_.v = 0; return; }

  float acc = st_.accel / 60.0f * stepsPerRev();         // steps per second squared
  float vmax = st_.rpm / 60.0f * stepsPerRev();          // steps per second
  long err = st_.target - st_.pos;

  float vdes = 0;
  if (st_.mode == ST_GOTO) {
    if (err != 0) {
      float d = sqrtf(2.0f * acc * fabsf((float)err));
      vdes = (err > 0 ? 1.0f : -1.0f) * fminf(vmax, d);
    }
  } else if (st_.mode == ST_RUN) {
    vdes = st_.runDir * st_.runSps;
  }

  float dv = acc * dt;
  if (st_.v < vdes) st_.v = fminf(vdes, st_.v + dv);
  else if (st_.v > vdes) st_.v = fmaxf(vdes, st_.v - dv);

  if (st_.mode == ST_GOTO && err == 0) { st_.v = 0; st_.frac = 0; st_.mode = ST_IDLE; }
  if (st_.mode == ST_STOPPING && st_.v == 0) { st_.target = st_.pos; st_.frac = 0; st_.mode = ST_IDLE; }

  if (st_.v != 0) {
    if (!st_.powered) stepperPower(true);                // wake the driver before moving
    st_.frac += fabsf(st_.v) * dt;
    long n = (long)st_.frac;
    st_.frac -= (float)n;
    if (n > 200) n = 200;                                // very slow loop: lose time, not position
    int dir = st_.v > 0 ? 1 : -1;
    bool arrived = false;
    if (st_.mode == ST_GOTO && ((err > 0 && dir > 0) || (err < 0 && dir < 0))) {
      long absErr = err < 0 ? -err : err;
      if (n >= absErr) { n = absErr; arrived = true; }   // never step past the target
    }
    if (n > 0) stepperPulse(dir, n);
    if (arrived) { st_.v = 0; st_.frac = 0; st_.mode = ST_IDLE; }
  }

  if (st_.mode == ST_IDLE && st_.v == 0 && !st_.hold && st_.powered) stepperPower(false);
}

void RafidEspApp::stepperSendAngle(unsigned long nowMs) {
  if (!st_.present || !st_.telemetry || !link_) return;
  if ((unsigned long)(nowMs - st_.lastSendMs) < 200) return;
  float deg = stepperAngle();
  bool moved = fabsf(deg - st_.lastSentDeg) >= 0.005f;
  if (!moved && (unsigned long)(nowMs - st_.lastSendMs) < 1000) return;   // idle: one update per second
  st_.lastSendMs = nowMs;
  st_.lastSentDeg = deg;
  char b[24];
  snprintf(b, sizeof(b), "STP,%.2f", (double)deg);
  link_->sendLine(b);
}
