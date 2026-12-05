// Host tests for RafidEspApp: parser, ramp, failsafe, telemetry, line queue and the stepper
// with a simulated clock. Build and run with run_tests.sh.
#include "Arduino.h"
#include "rafidespapp.h"
#include <vector>
#include <string>

static int g_fails = 0, g_checks = 0;
#define CHECK(c) do { g_checks++; if (!(c)) { g_fails++; printf("FAIL line %d: %s\n", __LINE__, #c); } } while (0)
#define CHECK_NEAR(a, b, tol) do { g_checks++; double _a = (a), _b = (b); if (fabs(_a - _b) > (tol)) { g_fails++; printf("FAIL line %d: %s = %g, expected %g +- %g\n", __LINE__, #a, _a, _b, (double)(tol)); } } while (0)

// ---- a link we control ------------------------------------------------------
struct TestLink : RafidEspLink {
  std::vector<std::string> in, sent; size_t next = 0; bool conn = true; bool started = false;
  bool begin() override { started = true; return true; }
  bool readLine(char* out, size_t max) override {
    if (next >= in.size()) return false;
    strncpy(out, in[next++].c_str(), max - 1); out[max - 1] = 0; return true;
  }
  void sendLine(const char* l) override { sent.push_back(l); }
  bool connected() override { return conn; }
  void push(const char* l) { in.push_back(l); }
};

// ---- recorded callbacks -------------------------------------------------------
static std::vector<std::pair<int,int>> g_drive, g_virt, g_servo;
static std::vector<std::string> g_unknown;
static int g_timeouts = 0, g_resumes = 0;
static void onDrive(int l, int r) { g_drive.push_back({l, r}); }
static void onVirt(int p, int v) { g_virt.push_back({p, v}); }
static void onServo(int n, int a) { g_servo.push_back({n, a}); }
static void onUnknown(const char* s) { g_unknown.push_back(s); }
static void onTimeout() { g_timeouts++; }
static void onResume() { g_resumes++; }

static void reset() {
  g_drive.clear(); g_virt.clear(); g_servo.clear(); g_unknown.clear(); g_timeouts = g_resumes = 0;
  memset(g_pin, 0, sizeof g_pin); g_pinHook = nullptr;
}
static void run(RafidEspApp& app, unsigned long totalUs, unsigned long stepUs) {
  for (unsigned long t = 0; t < totalUs; t += stepUs) { g_us += stepUs; app.update(); }
}
static void wire(RafidEspApp& app, TestLink& link) {
  app.onDrive(onDrive); app.onVirtual(onVirt); app.onServo(onServo); app.onUnknown(onUnknown);
  app.onTimeout(onTimeout); app.onResume(onResume);
  CHECK(app.begin(link));
}

// ---------------------------------------------------------------------------
static void testLineQueue() {
  RafidEspLineQueue q; char b[64];
  q.feed("F,6", 3); CHECK(!q.pop(b, sizeof b));
  q.feed("0\n", 2); CHECK(q.pop(b, sizeof b) && !strcmp(b, "F,60")); CHECK(!q.pop(b, sizeof b));
  q.feed("J,1,2\r\nS,0\r\n", 12); CHECK(q.pop(b, sizeof b) && !strcmp(b, "J,1,2")); CHECK(q.pop(b, sizeof b) && !strcmp(b, "S,0")); CHECK(!q.pop(b, sizeof b));
  q.feed("\n\n\r\r", 4); CHECK(!q.pop(b, sizeof b));                       // empty lines are ignored
  q.feed("V3=1", 4); q.endLine(); CHECK(q.pop(b, sizeof b) && !strcmp(b, "V3=1"));   // message end = line end
  std::string longLine(80, 'x'); q.feed(longLine.c_str(), 80); q.feed("\nF,5\n", 5);
  CHECK(q.pop(b, sizeof b) && !strcmp(b, "F,5")); CHECK(!q.pop(b, sizeof b));          // too-long line dropped, next one fine
  for (int i = 0; i < 30; i++) { q.feed("A\n", 2); }                                   // more than the 16 slots
  int n = 0; while (q.pop(b, sizeof b)) n++;
  CHECK(n == RafidEspLineQueue::SLOTS - 1);                                          // ring keeps SLOTS-1, never corrupts
  q.feed("OK\n", 3); CHECK(q.pop(b, sizeof b) && !strcmp(b, "OK"));                    // and recovers
}

static void testStreamLink() {
  SerialMock s; RafidEspStreamLink link(s); char b[64];
  CHECK(link.begin());
  s.in = "F,60\nJ,4"; CHECK(link.readLine(b, sizeof b) && !strcmp(b, "F,60")); CHECK(!link.readLine(b, sizeof b));
  s.in = "0,-5\n"; CHECK(link.readLine(b, sizeof b) && !strcmp(b, "J,40,-5"));
  link.sendLine("A1=2.0"); CHECK(s.out == "A1=2.0\n");
}

static void testParser() {
  reset(); TestLink link; RafidEspApp app; wire(app, link);
  app.enableRamp(false);
  app.handleLine("F,60");     CHECK(app.targetLeft() == 60 && app.targetRight() == 60);
  app.handleLine("B,40\r");   CHECK(app.targetLeft() == -40 && app.targetRight() == -40);
  app.handleLine("  L,50  "); CHECK(app.targetLeft() == -50 && app.targetRight() == 50);
  app.handleLine("R,70");     CHECK(app.targetLeft() == 70 && app.targetRight() == -70);
  app.handleLine("F,250");    CHECK(app.targetLeft() == 100);                  // power clamped
  app.handleLine("S,0");      CHECK(app.targetLeft() == 0 && app.targetRight() == 0);
  app.handleLine("J,40,-80"); CHECK(app.targetLeft() == -40 && app.targetRight() == -100);
  app.handleLine("J,0,0");    CHECK(app.targetLeft() == 0 && app.targetRight() == 0);
  app.handleLine("J,-30,50"); CHECK(app.targetLeft() == 20 && app.targetRight() == 80);
  app.handleLine("ACC,100"); app.handleLine("DEC,10"); CHECK(app.accel() == 100 && app.decel() == 10);
  app.handleLine("ACC,900"); app.handleLine("DEC,-5"); CHECK(app.accel() == 100 && app.decel() == 0);   // clamped

  app.handleLine("V3=1");   CHECK(g_virt.size() == 1 && g_virt[0].first == 3 && g_virt[0].second == 1 && app.value(3) == 1);
  app.handleLine("V12=60"); CHECK(app.value(12) == 60 && app.value(99) == 0);
  app.handleLine("V12=25"); CHECK(app.value(12) == 25);
  app.handleLine("S2=120"); CHECK(g_servo.size() == 1 && g_servo[0].first == 2 && g_servo[0].second == 120);
  app.handleLine("S1=999"); CHECK(g_servo[1].second == 180);                   // servo angle clamped
  app.handleLine("S1=-4");  CHECK(g_servo[2].second == 0);
  app.handleLine("S,0");    CHECK(g_servo.size() == 3);                        // stop is not a servo command
  app.handleLine("ST,STOP"); CHECK(g_servo.size() == 3 && g_unknown.empty());  // stepper not set up: ignored, not unknown

  app.handleLine("HELLO");  CHECK(g_unknown.size() == 1 && g_unknown[0] == "HELLO");
  app.handleLine("Z");      CHECK(g_unknown.size() == 1);                      // one character: ignored
  app.handleLine("");       app.handleLine(nullptr); CHECK(g_unknown.size() == 1);
  app.handleLine("J,5");    CHECK(g_unknown.size() == 2);                      // malformed joystick goes to onUnknown
}

static void testSwitchMap() {
  reset(); TestLink link; RafidEspApp app; wire(app, link);
  CHECK(app.mapSwitch(3, 18)); CHECK(g_pin[18] == LOW && g_mode[18] == OUTPUT);
  CHECK(app.mapSwitch(4, 19, false)); CHECK(g_pin[19] == HIGH);                // active low: off = HIGH
  app.handleLine("V3=1"); CHECK(g_pin[18] == HIGH);
  app.handleLine("V3=0"); CHECK(g_pin[18] == LOW);
  app.handleLine("V4=1"); CHECK(g_pin[19] == LOW);
  app.handleLine("V4=0"); CHECK(g_pin[19] == HIGH);
  app.handleLine("V9=1"); CHECK(g_pin[18] == LOW);                             // other pins do not touch it
  for (int i = 0; i < 14; i++) CHECK(app.mapSwitch(20 + i, 30 + i % 10));
  CHECK(!app.mapSwitch(99, 40));                                               // table of 16 is full
}

static void testRamp() {
  reset(); TestLink link; RafidEspApp app; wire(app, link);
  app.setAccel(60); app.setDecel(50);                    // up: 1.72 s for 0..100, down: 2.1 s
  app.handleLine("F,100");
  unsigned long t0 = g_us; int last = 0; bool mono = true;
  size_t i = 0; unsigned long reach100 = 0;
  while (g_us - t0 < 4000000UL) {
    g_us += 5000; app.update();
    for (; i < g_drive.size(); i++) { if (g_drive[i].first < last) mono = false; last = g_drive[i].first; }
    if (!reach100 && app.driveLeft() == 100) reach100 = g_us - t0;
    app.handleLine("F,100");                             // keep the failsafe quiet, like the held button does
  }
  CHECK(mono); CHECK(app.driveLeft() == 100 && app.driveRight() == 100);
  CHECK_NEAR(reach100 / 1e6, 1.72, 0.08);

  app.handleLine("S,0"); t0 = g_us; unsigned long reach0 = 0;
  while (g_us - t0 < 4000000UL) {
    g_us += 5000; app.update();
    if (!reach0 && app.driveLeft() == 0) reach0 = g_us - t0;
    app.handleLine("S,0");
  }
  CHECK_NEAR(reach0 / 1e6, 2.1, 0.1);

  // instant settings
  app.setAccel(100); app.setDecel(100); app.handleLine("F,100"); t0 = g_us; reach100 = 0;
  while (g_us - t0 < 1000000UL) { g_us += 5000; app.update(); if (!reach100 && app.driveLeft() == 100) { reach100 = g_us - t0; } app.handleLine("F,100"); }
  CHECK_NEAR(reach100 / 1e6, 0.2, 0.03);

  // reversing from +100 to -100 slows to zero first, then speeds up the other way (never jumps)
  app.setAccel(100); app.setDecel(100); app.handleLine("B,100");
  int prev = app.driveLeft(); bool smooth = true; bool crossedZero = false;
  for (int k = 0; k < 200; k++) { g_us += 5000; app.update(); app.handleLine("B,100"); int cur = app.driveLeft(); if (abs(cur - prev) > 10) smooth = false; if (cur <= 0 && prev > 0) crossedZero = true; if (cur == 0) crossedZero = true; prev = cur; }
  CHECK(smooth); CHECK(crossedZero); CHECK(app.driveLeft() == -100);

  // no ramp: the callback gets the target at once
  reset(); RafidEspApp app2; TestLink l2; wire(app2, l2); app2.enableRamp(false);
  app2.handleLine("F,70"); g_us += 25000; app2.update();
  CHECK(!g_drive.empty() && g_drive.back().first == 70 && g_drive.back().second == 70);
  app2.handleLine("J,50,0"); g_us += 25000; app2.update(); CHECK(g_drive.back().first == 50 && g_drive.back().second == -50);
}

static void testFailsafe() {
  reset(); TestLink link; RafidEspApp app; wire(app, link);
  app.setAccel(100); app.setDecel(0);                    // decel would take 4 s if it were used
  CHECK(app.commandAgeMs() > 1000000UL);                 // no command yet
  run(app, 2000000UL, 5000); CHECK(g_timeouts == 0);     // silence before any command is not a timeout

  app.handleLine("F,80");
  for (int k = 0; k < 120; k++) { g_us += 5000; app.update(); app.handleLine("F,80"); }   // 0.6 s at full ramp
  CHECK(app.driveLeft() == 80 && g_timeouts == 0);

  // the app goes quiet while the car is driven: stop fast, not at the soft decel rate
  unsigned long t0 = g_us; unsigned long stopAt = 0, timeoutAt = 0;
  while (g_us - t0 < 2000000UL) {
    g_us += 5000; app.update();
    if (!timeoutAt && g_timeouts == 1) timeoutAt = g_us - t0;
    if (!stopAt && app.driveLeft() == 0) stopAt = g_us - t0;
  }
  CHECK(g_timeouts == 1);                                // once, not every loop
  CHECK_NEAR(timeoutAt / 1e6, 0.6, 0.04);
  CHECK((stopAt - timeoutAt) / 1e6 < 0.3);               // 80 percent at the fastest rate is about 0.16 s
  CHECK(app.targetLeft() == 0);
  app.handleLine("F,10"); CHECK(g_resumes == 1);         // commands are back
  app.handleLine("F,10"); CHECK(g_resumes == 1);

  // a normal Stop with a soft decel must not be cut short by the failsafe
  reset(); TestLink l2; RafidEspApp b; wire(b, l2);
  b.setAccel(100); b.setDecel(0);
  b.handleLine("F,100"); for (int k = 0; k < 60; k++) { g_us += 5000; b.update(); b.handleLine("F,100"); }
  CHECK(b.driveLeft() == 100);
  b.handleLine("S,0"); t0 = g_us;
  while (g_us - t0 < 1000000UL) { g_us += 5000; b.update(); }                  // 1 s of silence after Stop
  CHECK(g_timeouts == 1);                                                      // the timeout callback still fires
  CHECK(b.driveLeft() > 60 && b.driveLeft() < 90);                             // 4 s decel: about 1 s in, still slowing gently

  // failsafe off
  reset(); TestLink l3; RafidEspApp c; wire(c, l3); c.setFailsafeMs(0); c.handleLine("F,50");
  run(c, 5000000UL, 5000); CHECK(g_timeouts == 0 && c.targetLeft() == 50);
  c.setFailsafeMs(300); run(c, 1000000UL, 5000); CHECK(g_timeouts == 1);       // can be turned on later
}

static void testUpdateReadsLink() {
  reset(); TestLink link; RafidEspApp app; wire(app, link);
  link.push("F,30"); link.push("V5=1"); link.push("S3=45");
  g_us += 30000; app.update();
  CHECK(app.targetLeft() == 30 && app.value(5) == 1 && g_servo.size() == 1 && g_servo[0].second == 45);
  for (int i = 0; i < 100; i++) link.push("V1=1");
  g_us += 30000; app.update(); CHECK(g_virt.size() == 1 + 32);                 // 32 lines per update at most
  CHECK(app.connected()); link.conn = false; CHECK(!app.connected());
}

static void testTelemetry() {
  reset(); TestLink link; RafidEspApp app; wire(app, link);
  app.sendAnalog(1, 23.456f);       CHECK(link.sent.back() == "A1=23.5");
  app.sendAnalog(3, 7.0f, 0);       CHECK(link.sent.back() == "A3=7");
  app.sendAnalog(2, -1.25f, 2);     CHECK(link.sent.back() == "A2=-1.25");
  app.sendDigital(2, true);         CHECK(link.sent.back() == "D2=1");
  app.sendDigital(5, false);        CHECK(link.sent.back() == "D5=0");
  app.sendRadar(90, 57);            CHECK(link.sent.back() == "RAD,90,57");
  app.sendRadar(359, 0);            CHECK(link.sent.back() == "RAD,359,0");
  app.sendLine("HELLO");            CHECK(link.sent.back() == "HELLO");
  RafidEspApp bare; bare.sendLine("x"); bare.sendAnalog(1, 1);               // no link set: must not crash
}

// ---- stepper -----------------------------------------------------------------
static const int STEP = 26, DIR = 27, EN = 14;
static long g_pulses = 0, g_net = 0, g_maxNet = 0; static std::vector<unsigned long> g_pulseTimes; static unsigned long g_lastHighUs = 0, g_minHigh = 1000000;
static void stepHook(int pin, int level) {
  if (pin == STEP) {
    if (level == HIGH) { g_pulses++; g_net += g_pin[DIR] ? 1 : -1; if (g_net > g_maxNet) g_maxNet = g_net; g_pulseTimes.push_back(g_us); g_lastHighUs = g_us; }
    else if (g_us - g_lastHighUs < g_minHigh) g_minHigh = g_us - g_lastHighUs;
  }
}
static void stepReset() { g_pulses = 0; g_net = 0; g_maxNet = 0; g_pulseTimes.clear(); g_minHigh = 1000000; }
static bool runUntilIdle(RafidEspApp& app, unsigned long maxUs, unsigned long stepUs, unsigned long* took = nullptr) {
  unsigned long t0 = g_us;
  while (g_us - t0 < maxUs) { g_us += stepUs; app.update(); if (!app.stepperBusy()) { if (took) *took = g_us - t0; return true; } }
  if (took) *took = g_us - t0;
  return false;
}
// highest pulse rate over any 50 ms window, steps per second
static double peakRate() {
  double best = 0; size_t j = 0;
  for (size_t i = 0; i < g_pulseTimes.size(); i++) { while (g_pulseTimes[i] - g_pulseTimes[j] > 50000) j++; double r = (i - j + 1) / 0.05; if (r > best) best = r; }
  return best;
}

static void testStepperGoto() {
  reset(); stepReset(); TestLink link; RafidEspApp app; wire(app, link); g_pinHook = stepHook;
  app.stepperBegin(STEP, DIR, EN);
  CHECK(g_mode[STEP] == OUTPUT && g_mode[DIR] == OUTPUT && g_mode[EN] == OUTPUT);
  CHECK(g_pin[EN] == LOW);                               // enabled (active low)
  app.handleLine("ST,CFG,200,16,60,300,0,1");            // 3200 steps/rev, 60 rpm = 3200 steps/s, 300 rpm/s = 16000 steps/s2
  app.handleLine("ST,GOTO,180");
  CHECK(app.stepperBusy());
  unsigned long took = 0;
  CHECK(runUntilIdle(app, 3000000UL, 100, &took));
  CHECK(g_pulses == 1600 && g_net == 1600);              // exactly half a turn, forward, no overshoot
  CHECK_NEAR(app.stepperAngle(), 180.0, 0.01);
  CHECK_NEAR(took / 1e6, 0.70, 0.08);                    // 0.2 s up + 0.3 s cruise + 0.2 s down
  CHECK(peakRate() < 3200 * 1.06 && peakRate() > 3200 * 0.9);   // top speed respected and reached
  CHECK(g_pin[DIR] == HIGH);
  CHECK(g_minHigh >= 4);                                 // STEP pulse at least 4 us wide

  stepReset(); app.handleLine("ST,MOVE,-45");            // relative, backwards
  CHECK(runUntilIdle(app, 3000000UL, 100)); CHECK(g_pulses == 400 && g_net == -400); CHECK_NEAR(app.stepperAngle(), 135.0, 0.01);
  CHECK(g_pin[DIR] == LOW);

  stepReset(); app.handleLine("ST,GOTO,135");            // already there
  CHECK(runUntilIdle(app, 100000UL, 100)); CHECK(g_pulses == 0);

  stepReset(); app.handleLine("ST,GOTO,-90");            // through zero to a negative angle
  CHECK(runUntilIdle(app, 3000000UL, 100)); CHECK(g_net == -2000 && g_pulses == 2000); CHECK_NEAR(app.stepperAngle(), -90.0, 0.01);   // 135 to -90 is 225 degrees = 2000 steps

  app.handleLine("ST,ZERO"); CHECK_NEAR(app.stepperAngle(), 0.0, 1e-6); CHECK(!app.stepperBusy());
  stepReset(); app.handleLine("ST,MOVE,1"); CHECK(runUntilIdle(app, 1000000UL, 100)); CHECK(g_pulses == 9);   // 1 degree = 8.9 steps -> 9

  // whole-degree angles must read back exactly, so (int)stepperAngle() is never one short
  app.handleLine("ST,ZERO"); app.handleLine("ST,GOTO,90");
  CHECK(runUntilIdle(app, 3000000UL, 100)); CHECK((int)app.stepperAngle() == 90 && app.stepperAngle() == 90.0f);
  app.handleLine("ST,GOTO,270"); CHECK(runUntilIdle(app, 3000000UL, 100)); CHECK((int)app.stepperAngle() == 270);
  app.handleLine("ST,GOTO,45");  CHECK(runUntilIdle(app, 3000000UL, 100)); CHECK((int)app.stepperAngle() == 45);
}

static void testStepperSlowLoop() {
  // update() called only every 2 ms (a busy loop): bursts of steps, position must still be exact
  reset(); stepReset(); TestLink link; RafidEspApp app; wire(app, link); g_pinHook = stepHook;
  app.stepperBegin(STEP, DIR, EN); app.handleLine("ST,CFG,200,16,60,300,0,1");
  app.handleLine("ST,GOTO,360");
  CHECK(runUntilIdle(app, 5000000UL, 2000)); CHECK(g_pulses == 3200 && g_net == 3200);

  // a new target just ahead while running fast, on a slow loop (about 6 steps per update): must stop on it, never past it
  stepReset(); app.stepperZero(); app.handleLine("ST,GOTO,3600");
  run(app, 400000UL, 2000);
  float a0 = app.stepperAngle(); char cmd[40]; snprintf(cmd, sizeof cmd, "ST,GOTO,%.4f", a0 + 0.45f);
  long wantSteps = lroundf((a0 + 0.45f) * 3200.0f / 360.0f);
  CHECK(g_net < wantSteps);                                // still short of it when the target changes
  app.handleLine(cmd);
  CHECK(runUntilIdle(app, 2000000UL, 2000));
  CHECK(g_net == wantSteps && g_maxNet == wantSteps);      // arrived exactly, no overshoot
}

static void testStepperRun() {
  reset(); stepReset(); TestLink link; RafidEspApp app; wire(app, link); g_pinHook = stepHook;
  app.stepperBegin(STEP, DIR, EN); app.handleLine("ST,CFG,200,16,60,300,0,1");
  app.handleLine("ST,RUN,60");
  unsigned long t0 = g_us; long at05 = 0;
  while (g_us - t0 < 1000000UL) { g_us += 100; app.update(); if (!at05 && g_us - t0 >= 500000UL) at05 = g_pulses; app.handleLine("ST,RUN,60"); }
  CHECK_NEAR((g_pulses - at05) / 0.5, 3200, 80);         // 60 rpm: 3200 steps per second once up to speed
  CHECK(app.stepperBusy() && g_pin[DIR] == HIGH);
  app.handleLine("ST,STOP"); stepReset();
  unsigned long took = 0; CHECK(runUntilIdle(app, 1000000UL, 100, &took));
  CHECK_NEAR(took / 1e6, 0.2, 0.05); CHECK_NEAR(g_pulses, 320, 12);   // v2 / 2a = 320 steps to stop
  CHECK(!app.stepperBusy());

  // negative speed = counter-clockwise
  long before = g_net; app.handleLine("ST,RUN,-30");
  t0 = g_us; while (g_us - t0 < 500000UL) { g_us += 100; app.update(); app.handleLine("ST,RUN,-30"); }
  CHECK(g_pin[DIR] == LOW && g_net < before - 500); CHECK(app.stepperAngle() < 0 || g_net < 0);
  app.handleLine("ST,RUN,0"); CHECK(runUntilIdle(app, 1000000UL, 100));

  // a held jog button stops when its repeats stop (failsafe), without the car being involved
  app.handleLine("ST,RUN,30"); g_timeouts = 0;
  t0 = g_us; while (g_us - t0 < 500000UL) { g_us += 100; app.update(); app.handleLine("ST,RUN,30"); }
  CHECK(app.stepperBusy());
  unsigned long stopped = 0; t0 = g_us;
  while (g_us - t0 < 2000000UL) { g_us += 100; app.update(); if (!app.stepperBusy()) { stopped = g_us - t0; break; } }
  CHECK(stopped > 0 && stopped < 1000000UL);             // 0.6 s of silence, then a short deceleration
  CHECK(g_timeouts == 1);
}

static void testStepperSettings() {
  reset(); stepReset(); TestLink link; RafidEspApp app; wire(app, link); g_pinHook = stepHook;
  app.stepperBegin(STEP, DIR, EN); app.handleLine("ST,CFG,200,16,60,300,0,1");

  // enable pin and the motor switch
  app.handleLine("ST,EN,0"); CHECK(g_pin[EN] == HIGH);   // released
  app.handleLine("ST,GOTO,90"); CHECK(!app.stepperBusy());   // ignored while released
  app.handleLine("ST,RUN,30"); CHECK(!app.stepperBusy());
  g_us += 1000; app.update(); CHECK(g_pulses == 0);
  app.handleLine("ST,EN,1"); CHECK(g_pin[EN] == LOW);
  app.handleLine("ST,GOTO,90"); CHECK(runUntilIdle(app, 2000000UL, 100)); CHECK(g_pulses == 800);

  // invert flips the direction pin
  stepReset(); app.handleLine("ST,CFG,200,16,60,300,1,1"); app.handleLine("ST,MOVE,10");
  CHECK(runUntilIdle(app, 2000000UL, 100)); CHECK(g_pin[DIR] == LOW);                 // forward + invert = LOW
  CHECK_NEAR(app.stepperAngle(), 100.0, 0.05);                                        // angle still counts up

  // changing steps per revolution keeps the angle
  app.handleLine("ST,CFG,2048,8,60,300,0,1");
  CHECK_NEAR(app.stepperAngle(), 100.0, 0.05);
  stepReset(); app.handleLine("ST,MOVE,90"); CHECK(runUntilIdle(app, 3000000UL, 100)); CHECK(g_pulses == 4096);   // 2048*8/4

  // no hold torque: driver released when idle, woken for the next move
  app.handleLine("ST,CFG,200,16,60,300,0,0");
  CHECK(runUntilIdle(app, 100000UL, 100) || true); g_us += 1000; app.update();
  CHECK(g_pin[EN] == HIGH);
  app.handleLine("ST,MOVE,5"); g_us += 100; app.update(); CHECK(g_pin[EN] == LOW);
  CHECK(runUntilIdle(app, 2000000UL, 100)); g_us += 1000; app.update(); CHECK(g_pin[EN] == HIGH);

  // active-high enable pin
  reset(); RafidEspApp b; TestLink l2; wire(b, l2); b.stepperBegin(STEP, DIR, EN, false);
  CHECK(g_pin[EN] == HIGH); b.handleLine("ST,EN,0"); CHECK(g_pin[EN] == LOW);
  // no enable pin at all
  reset(); RafidEspApp c; TestLink l3; wire(c, l3); c.stepperBegin(STEP, DIR); c.handleLine("ST,CFG,200,16,60,300,0,0"); c.handleLine("ST,MOVE,5");
  CHECK(runUntilIdle(c, 2000000UL, 100));
  // config values are bounded
  c.handleLine("ST,CFG,0,0,0,0,0,0"); c.handleLine("ST,GOTO,10"); CHECK(runUntilIdle(c, 30000000UL, 1000));
}

static void testStepperTelemetry() {
  reset(); stepReset(); TestLink link; RafidEspApp app; wire(app, link);
  app.stepperBegin(STEP, DIR, EN); app.handleLine("ST,CFG,200,16,60,300,0,1");
  app.handleLine("ST,GOTO,180"); runUntilIdle(app, 3000000UL, 100);
  g_us += 300000; app.update();
  std::vector<std::string> stp; for (auto& s : link.sent) if (s.rfind("STP,", 0) == 0) stp.push_back(s);
  CHECK(stp.size() >= 3 && stp.size() <= 6);             // about every 200 ms while moving, 0.7 s of motion
  CHECK(stp.back() == "STP,180.00");
  // idle: one update per second, not a flood
  link.sent.clear(); run(app, 5000000UL, 10000);
  int n = 0; for (auto& s : link.sent) if (s.rfind("STP,", 0) == 0) n++;
  CHECK(n >= 4 && n <= 6);
  app.stepperTelemetry(false); link.sent.clear(); run(app, 3000000UL, 10000); CHECK(link.sent.empty());
}

static void testPing() {
  reset(); TestLink l1; RafidEspApp a; wire(a, l1);
  l1.sent.clear(); a.handleLine("PING,12345");
  CHECK(l1.sent.size() == 1 && l1.sent[0] == "PONG,12345");              // answered with the same token
  CHECK(a.commandAgeMs() > 1000000UL);                                   // a ping is not a command
  CHECK(g_unknown.empty() && g_drive.empty());

  // pings must not keep the failsafe alive: the car still stops when the drive commands stop
  reset(); TestLink l2; RafidEspApp b; wire(b, l2);
  b.setAccel(100); b.setDecel(0);
  b.handleLine("F,80"); for (int k = 0; k < 120; k++) { g_us += 5000; b.update(); b.handleLine("F,80"); }
  CHECK(b.driveLeft() == 80);
  unsigned long t0 = g_us; int pings = 0;
  while (g_us - t0 < 1500000UL) {
    g_us += 5000; b.update();
    if (((g_us - t0) / 5000) % 20 == 0) { b.handleLine("PING,1"); pings++; }      // a ping every 100 ms
  }
  CHECK(pings > 10);
  CHECK(g_timeouts == 1 && b.driveLeft() == 0);

  // a ping does not count as "commands are back" either
  int r = g_resumes; b.handleLine("PING,2"); CHECK(g_resumes == r);
  b.handleLine("F,10"); CHECK(g_resumes == r + 1);

  // an over-long token is cut, never overflows
  reset(); TestLink l3; RafidEspApp c; wire(c, l3);
  std::string t(58, '7'); std::string line = "PING," + t; l3.sent.clear(); c.handleLine(line.c_str());
  CHECK(l3.sent.size() == 1 && l3.sent[0].size() <= 39 && l3.sent[0].rfind("PONG,7", 0) == 0);
}

int main() {
  testLineQueue(); testStreamLink(); testParser(); testSwitchMap(); testRamp(); testFailsafe(); testUpdateReadsLink();
  testTelemetry(); testStepperGoto(); testStepperSlowLoop(); testStepperRun(); testStepperSettings(); testStepperTelemetry(); testPing();
  printf("%d checks, %d failed\n", g_checks, g_fails);
  return g_fails ? 1 : 0;
}
