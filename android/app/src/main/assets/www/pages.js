'use strict';
/* ESP Control: RC car (buttons), joystick, dashboard, switches. */
(function () {
  var E = window.E, h = E.h, clamp = E.clamp;
  var NS = 'http://www.w3.org/2000/svg';

  function pageHead(title, sub, color, right) {
    return h('div', { class: 'ph' },
      h('div', null, h('h1', { class: 'd' }, title), h('div', { class: 'sub', style: 'color:' + color }, sub)),
      right || null);
  }

  // ---------------------------------------------------------------------------------------
  // Drive tuning sheet: ACC and DEC
  // ---------------------------------------------------------------------------------------
  E.openTune = function (onChange) {
    var cfg = E.cfg;
    var accT = h('b', { class: 'm' }), decT = h('b', { class: 'm' }), accS = h('div', { class: 'hint' }), decS = h('div', { class: 'hint' });
    var sendAcc = E.throttle(function () { E.send('ACC,' + cfg.acc, 'nt'); }, 120);
    var sendDec = E.throttle(function () { E.send('DEC,' + cfg.dec, 'nt'); }, 120);
    function paint() {
      accT.textContent = cfg.acc; decT.textContent = cfg.dec;
      accS.textContent = 'Zero to full speed in about ' + E.secsOf(cfg.acc).toFixed(1) + ' s';
      decS.textContent = 'Full speed to stop in about ' + E.secsOf(cfg.dec).toFixed(1) + ' s';
      if (onChange) onChange();
    }
    var sa = E.slider({ max: 100, value: cfg.acc, color: '#22d3ee', aria: 'Acceleration', onInput: function (v) { cfg.acc = v; paint(); sendAcc(); E.save(); }, onEnd: function () { sendAcc.flush(); } });
    var sd = E.slider({ max: 100, value: cfg.dec, color: '#f472b6', aria: 'Deceleration', onInput: function (v) { cfg.dec = v; paint(); sendDec(); E.save(); }, onEnd: function () { sendDec.flush(); } });
    var presets = [['Soft', 30, 30], ['Normal', 60, 50], ['Sport', 85, 70], ['Instant', 100, 100]];
    var pc = E.chips(presets.map(function (p) { return [p[0], p[0]]; }), '', function (name) {
      var p = presets.filter(function (q) { return q[0] === name; })[0];
      cfg.acc = p[1]; cfg.dec = p[2]; sa.set(cfg.acc); sd.set(cfg.dec); paint(); E.send('ACC,' + cfg.acc, 'nt'); E.send('DEC,' + cfg.dec, 'nt'); E.save();
    });
    var body = h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
      h('div', { class: 'hint' }, 'How fast the motors speed up (ACC) and slow down (DEC). The ESP does the ramp, so it works even if the phone link drops.'),
      h('div', null, h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Acceleration  ACC'), accT), sa.el, accS),
      h('div', null, h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Deceleration  DEC'), decT), sd.el, decS),
      h('div', null, h('div', { class: 'lbl', style: 'margin-bottom:6px' }, 'Presets'), pc.el));
    paint();
    E.sheet('Drive tuning', body);
  };

  function tunePill(cls) {
    var a = h('span', null), b = h('span', null);
    var btn = h('button', { type: 'button', class: 'pill ' + (cls || 'cy'), 'aria-label': 'Acceleration and deceleration settings', onclick: function () { E.buzz(); E.openTune(paint); } },
      h('span', { html: E.icon('tune', 20) }), h('span', { class: 'm', style: 'font-size:11px;font-weight:700;line-height:1.25;text-align:left' }, h('span', { style: 'display:block' }, a), h('span', { style: 'display:block' }, b)));
    function paint() { a.textContent = 'ACC ' + E.cfg.acc; b.textContent = 'DEC ' + E.cfg.dec; }
    paint();
    return btn;
  }

  // ---------------------------------------------------------------------------------------
  // RC car: buttons
  // ---------------------------------------------------------------------------------------
  E.pages.buttons = {
    mount: function (root) {
      var cfg = E.cfg;
      var P = { speed: 0, cdir: 1, road: 0, held: '', lights: false, horn: false, boost: false };
      function power() { return Math.min(100, Math.round(cfg.gear * 20 * (P.boost ? 1.2 : 1))); }

      var car = h('div', { class: 'hero card' });
      car.innerHTML =
        '<svg class="car" viewBox="0 0 350 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
        '<defs><linearGradient id="bodyG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#6366f1"/></linearGradient>' +
        '<linearGradient id="beamG" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fde68a" stop-opacity=".75"/><stop offset="1" stop-color="#fde68a" stop-opacity="0"/></linearGradient>' +
        '<linearGradient id="flameG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbbf24"/><stop offset="1" stop-color="#ff3d9a" stop-opacity="0"/></linearGradient></defs>' +
        '<rect x="40" y="0" width="3" height="200" fill="rgba(34,211,238,.35)"/><rect x="307" y="0" width="3" height="200" fill="rgba(34,211,238,.35)"/>' +
        '<g id="dashes"></g>' +
        '<g id="tilt">' +
        '<polygon id="beamL" points="143,40 155,40 172,0 126,0" fill="url(#beamG)" opacity="0"/><polygon id="beamR" points="195,40 207,40 224,0 178,0" fill="url(#beamG)" opacity="0"/>' +
        '<rect x="127" y="28" width="96" height="148" rx="34" fill="rgba(34,211,238,.14)"/>' +
        '<rect x="124" y="122" width="14" height="34" rx="5" fill="#0b1226" stroke="#67e8f9" stroke-width="1.5"/><rect x="212" y="122" width="14" height="34" rx="5" fill="#0b1226" stroke="#67e8f9" stroke-width="1.5"/>' +
        '<rect id="fwL" x="124" y="46" width="14" height="34" rx="5" fill="#0b1226" stroke="#67e8f9" stroke-width="1.5"/><rect id="fwR" x="212" y="46" width="14" height="34" rx="5" fill="#0b1226" stroke="#67e8f9" stroke-width="1.5"/>' +
        '<rect x="135" y="32" width="80" height="136" rx="26" fill="url(#bodyG)"/><rect x="171" y="32" width="8" height="136" fill="rgba(255,255,255,.30)"/>' +
        '<path d="M149 96 L201 96 L196 68 L154 68 Z" fill="#0b1226"/><path d="M152 134 L198 134 L201 150 L149 150 Z" fill="#0b1226"/>' +
        '<rect id="lamps1" x="141" y="36" width="16" height="7" rx="3" fill="#fde68a" opacity=".3"/><rect id="lamps2" x="193" y="36" width="16" height="7" rx="3" fill="#fde68a" opacity=".3"/>' +
        '<rect id="tail1" x="141" y="160" width="16" height="6" rx="3" fill="#ff5470" opacity=".3"/><rect id="tail2" x="193" y="160" width="16" height="6" rx="3" fill="#ff5470" opacity=".3"/>' +
        '<polygon id="flame" points="160,172 190,172 175,200" fill="url(#flameG)" opacity="0"/></g></svg>' +
        '<div class="spd"><div class="lbl">SPEED</div><b id="spd">0<small>%</small></b><div class="ramp" id="ramp">STOPPED</div></div>' +
        '<div class="pwm" id="pwm">PWM 0/255</div>' +
        '<div class="cmd tx" id="cmd">TX &#8250; S,0</div><div class="beep" id="beep">BEEP</div>';
      var g = car.querySelector('#dashes'), dashes = [];
      for (var side = 0; side < 2; side++) for (var i = 0; i < 5; i++) {
        var r = document.createElementNS(NS, 'rect');
        r.setAttribute('x', side ? 276 : 70); r.setAttribute('width', 5); r.setAttribute('height', 26); r.setAttribute('rx', 2.5); r.setAttribute('fill', 'rgba(255,255,255,.20)');
        g.appendChild(r); dashes.push(r);
      }
      var q = function (id) { return car.querySelector('#' + id); };

      // direction pad
      var padBtns = {};
      var def = [null, ['F', 'Forward', 'up'], null, ['L', 'Left', 'left'], ['S', 'Stop', 'stop'], ['R', 'Right', 'right'], null, ['B', 'Back', 'down'], null];
      var stopSend = function () { E.send('S,0', 'nt'); setTimeout(function () { E.send('S,0', 'nt'); }, 120); };
      var pad = h('div', { class: 'pad' }, def.map(function (d) {
        if (!d) return h('div');
        var id = d[0];
        var b = h('button', { type: 'button', class: id === 'S' ? 'stop' : '', 'aria-label': d[1], html: E.icon(d[2], 34) });
        b.querySelector('svg').style.strokeWidth = 2.4;
        padBtns[id] = b;
        if (id === 'S') {
          E.pressable(b, function () { P.held = ''; P.boost = false; E.stopHold('rc', true); stopSend(); paintActs(); b.classList.add('on'); }, function () { b.classList.remove('on'); });
        } else {
          E.pressable(b, function () {
            P.held = id;
            E.startHold('rc', function () { E.send(P.held + ',' + power()); });
            E.onHoldStop('rc', stopSend);
          }, function () { if (P.held === id) { P.held = ''; E.stopHold('rc'); } });
        }
        return b;
      }));

      // lights, horn, boost
      var acts = {};
      function act(key, label, icon, cls) {
        var b = h('button', { type: 'button', class: 'act ' + cls, 'aria-pressed': 'false', html: E.icon(icon, 26) + '<span>' + label + '</span>' });
        acts[key] = b; return b;
      }
      var bl = act('lights', 'Lights', 'bulb', 'lights'), bh = act('horn', 'Horn', 'horn', 'horn'), bb = act('boost', 'Boost', 'bolt', 'boost');
      bl.addEventListener('click', function () { E.buzz(); P.lights = !P.lights; E.send('V21=' + (P.lights ? 1 : 0)); paintActs(); });
      bb.addEventListener('click', function () { E.buzz(); P.boost = !P.boost; paintActs(); });
      E.pressable(bh, function () { P.horn = true; E.startHold('horn', function () { E.send('V22=1'); }); E.onHoldStop('horn', function () { E.send('V22=0', 'nt'); setTimeout(function () { E.send('V22=0', 'nt'); }, 120); }); paintActs(); },
        function () { P.horn = false; E.stopHold('horn'); paintActs(); });
      function paintActs() {
        acts.lights.classList.toggle('on', P.lights); acts.lights.setAttribute('aria-pressed', P.lights);
        acts.horn.classList.toggle('on', P.horn);
        acts.boost.classList.toggle('on', P.boost); acts.boost.setAttribute('aria-pressed', P.boost);
        q('beep').classList.toggle('on', P.horn);
        q('lamps1').setAttribute('opacity', P.lights ? 1 : 0.3); q('lamps2').setAttribute('opacity', P.lights ? 1 : 0.3);
        q('beamL').setAttribute('opacity', P.lights ? 0.9 : 0); q('beamR').setAttribute('opacity', P.lights ? 0.9 : 0);
        gearInfo.textContent = cfg.gear + ' / 5 · ' + (cfg.gear * 20) + '% max' + (P.boost ? ' · boost' : '');
      }

      // gears
      var gcol = ['#22d3ee', '#38bdf8', '#a78bfa', '#f472b6', '#ff3d9a'];
      var gearInfo = h('small', null);
      var gbs = [1, 2, 3, 4, 5].map(function (n) {
        return h('button', { type: 'button', class: 'gb', 'aria-label': 'Gear ' + n, onclick: function () { E.buzz(); cfg.gear = n; E.save(); paintGears(); paintActs(); } }, n);
      });
      function paintGears() {
        gbs.forEach(function (b, i) {
          var on = i < cfg.gear;
          b.style.background = on ? gcol[i] : 'rgba(255,255,255,.10)';
          b.style.color = on ? '#04101f' : '#aab6dc';
          b.style.boxShadow = on ? '0 0 14px ' + gcol[i] + '88' : 'none';
        });
      }
      var gears = h('div', { class: 'gears card' }, h('span', { class: 'lbl' }, 'Gear'), gbs, gearInfo);

      root.append(h('div', { class: 'page' },
        pageHead('RC Car', 'Button control', '#22d3ee', tunePill('cy')),
        car,
        h('div', { class: 'ctl' }, pad, h('div', { class: 'side' }, bl, bh, bb)),
        gears));
      paintGears(); paintActs();

      return {
        update: function (dt) {
          var held = P.held, target = 0;
          if (held === 'F' || held === 'B') { target = power(); P.cdir = held === 'F' ? 1 : -1; }
          else if (held === 'L' || held === 'R') { target = power() / 2; P.cdir = 0.5; }
          P.speed = E.rampAbs(P.speed, target, dt);
          P.road = (P.road + P.cdir * P.speed * 2.1 * dt + 260) % 260;
          for (var i = 0; i < dashes.length; i++) dashes[i].setAttribute('y', ((Math.floor(i % 5) * 52 + P.road) % 260) - 30);
          for (var key in padBtns) padBtns[key].classList.toggle('on', key !== 'S' && held === key);
          var tl = held === 'L' ? -4 : (held === 'R' ? 4 : 0);
          q('tilt').setAttribute('transform', 'rotate(' + (tl * Math.min(1, P.speed / 25)).toFixed(1) + ' 175 100)');
          var st = held === 'L' ? -18 : (held === 'R' ? 18 : 0);
          q('fwL').setAttribute('transform', 'rotate(' + st + ' 131 63)'); q('fwR').setAttribute('transform', 'rotate(' + st + ' 219 63)');
          var braking = P.speed > target + 0.5 && P.speed > 2;
          q('tail1').setAttribute('opacity', braking || held === 'B' ? 1 : 0.3); q('tail2').setAttribute('opacity', braking || held === 'B' ? 1 : 0.3);
          q('flame').setAttribute('opacity', P.speed > 6 && P.cdir > 0 ? Math.min(1, P.speed / 60) : 0);
          q('spd').firstChild.nodeValue = Math.round(P.speed);
          q('pwm').textContent = 'PWM ' + Math.round(P.speed * 2.55) + '/255';
          var rp = q('ramp');
          if (P.speed < target - 0.5) { rp.textContent = 'ACCELERATING'; rp.style.color = '#a3e635'; }
          else if (braking) { rp.textContent = 'BRAKING'; rp.style.color = '#ff8a9d'; }
          else if (P.speed > 1) { rp.textContent = 'CRUISING'; rp.style.color = '#67e8f9'; }
          else { rp.textContent = 'STOPPED'; rp.style.color = '#9aa8d0'; }
          q('cmd').innerHTML = 'TX &#8250; ' + (held ? held + ',' + power() : 'S,0');
        },
        release: function () { P.held = ''; P.horn = false; if (padBtns.S) padBtns.S.classList.remove('on'); }
      };
    }
  };

  // ---------------------------------------------------------------------------------------
  // Joystick
  // ---------------------------------------------------------------------------------------
  E.pages.joystick = {
    mount: function (root) {
      var J = { x: 0, y: 0, active: false, mL: 0, mR: 0 };
      var joy = h('div', { class: 'joy', role: 'application', 'aria-label': 'Joystick. Drag to drive.' });
      var ticks = '';
      for (var i = 0; i < 36; i++) {
        var a = i * 10 * Math.PI / 180, r1 = i % 3 === 0 ? 118 : 124;
        ticks += '<line x1="' + (150 + r1 * Math.cos(a)).toFixed(1) + '" y1="' + (150 + r1 * Math.sin(a)).toFixed(1) + '" x2="' + (150 + 132 * Math.cos(a)).toFixed(1) + '" y2="' + (150 + 132 * Math.sin(a)).toFixed(1) + '" stroke="rgba(255,255,255,.28)" stroke-width="1.5"/>';
      }
      joy.innerHTML = '<svg viewBox="0 0 300 300" aria-hidden="true"><defs><radialGradient id="jb" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(139,92,246,.30)"/><stop offset="1" stop-color="rgba(34,211,238,.06)"/></radialGradient>' +
        '<radialGradient id="jk" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#67e8f9"/><stop offset="1" stop-color="#6366f1"/></radialGradient></defs>' +
        '<circle cx="150" cy="150" r="138" fill="url(#jb)" stroke="rgba(255,255,255,.2)" stroke-width="2"/>' + ticks +
        '<circle cx="150" cy="150" r="100" fill="none" stroke="rgba(255,255,255,.14)" stroke-dasharray="4 6"/>' +
        '<line x1="150" y1="30" x2="150" y2="270" stroke="rgba(255,255,255,.14)"/><line x1="30" y1="150" x2="270" y2="150" stroke="rgba(255,255,255,.14)"/>' +
        '<line id="jl" x1="150" y1="150" x2="150" y2="150" stroke="#22d3ee" stroke-width="3" stroke-linecap="round" opacity=".7"/>' +
        '<g id="jk2"><circle r="44" fill="rgba(34,211,238,.25)"/><circle r="36" fill="url(#jk)" stroke="rgba(255,255,255,.7)" stroke-width="2"/></g></svg>';
      var knob = joy.querySelector('#jk2'), line = joy.querySelector('#jl');
      function setKnob() {
        knob.setAttribute('transform', 'translate(' + (150 + J.x * 100).toFixed(1) + ',' + (150 - J.y * 100).toFixed(1) + ')');
        line.setAttribute('x2', (150 + J.x * 100).toFixed(1)); line.setAttribute('y2', (150 - J.y * 100).toFixed(1));
      }
      function point(ev) {
        var r = joy.getBoundingClientRect(), k = r.width / 300;
        var nx = (ev.clientX - (r.left + r.width / 2)) / k / 100, ny = -((ev.clientY - (r.top + r.height / 2)) / k) / 100;
        var mg = Math.hypot(nx, ny);
        if (mg > 1) { nx /= mg; ny /= mg; mg = 1; }
        if (mg < 0.05) { nx = 0; ny = 0; }
        J.x = nx; J.y = ny; setKnob();
      }
      var sendJ = function () { E.send('J,' + Math.round(J.x * 100) + ',' + Math.round(J.y * 100)); };
      var stopJ = function () { E.send('J,0,0', 'nt'); setTimeout(function () { E.send('J,0,0', 'nt'); }, 120); };
      joy.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        try { joy.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
        E.buzz(); J.active = true; point(ev);
        E.startHold('joy', sendJ); E.onHoldStop('joy', stopJ);
      });
      joy.addEventListener('pointermove', function (ev) { if (J.active) point(ev); });
      var end = function () { if (!J.active) return; J.active = false; J.x = 0; J.y = 0; setKnob(); E.stopHold('joy'); };
      joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end); joy.addEventListener('lostpointercapture', end);

      var rd = {};
      var reads = h('div', { class: 'reads' }, [['X', '#22d3ee'], ['Y', '#a3e635'], ['ANGLE', '#fbbf24'], ['POWER', '#ff3d9a']].map(function (r) {
        var b = h('b', { style: 'color:' + r[1] }, '0');
        rd[r[0]] = b;
        return h('div', { class: 'card' }, h('span', { class: 'lbl' }, r[0]), b);
      }));
      var bars = {};
      function mrow(name) {
        var fill = h('i'), val = h('b', null, '0%');
        bars[name] = { fill: fill, val: val };
        return h('div', { class: 'mrow' }, h('span', { class: 'lbl' }, name), h('div', { class: 'mbar' }, fill), val);
      }
      var motors = h('div', { class: 'motors card' }, mrow('MOTOR L'), mrow('MOTOR R'));
      var cmd = h('span', { class: 'tx' }, 'TX › J,0,0');
      root.append(h('div', { class: 'page' },
        pageHead('Joystick', 'Analog drive', '#a78bfa', tunePill('vi')),
        h('div', { class: 'joywrap' }, joy), reads, motors,
        h('div', { class: 'log', style: 'text-align:center' }, cmd)));
      function bar(b, v) {
        var half = Math.abs(v) / 2;
        b.fill.style.left = (v >= 0 ? 50 : 50 - half) + '%'; b.fill.style.width = half + '%';
        b.fill.style.background = v >= 0 ? 'linear-gradient(90deg,#ff3d9a,#8b5cf6)' : 'linear-gradient(90deg,#fbbf24,#fb923c)';
        b.val.textContent = (v > 0.5 ? '+' : '') + Math.round(v) + '%';
      }
      setKnob();
      return {
        update: function (dt) {
          var tl = clamp((J.y + J.x) * 100, -100, 100), tr = clamp((J.y - J.x) * 100, -100, 100);
          J.mL = E.rampAbs(J.mL, tl, dt); J.mR = E.rampAbs(J.mR, tr, dt);
          bar(bars['MOTOR L'], J.mL); bar(bars['MOTOR R'], J.mR);
          var mag = Math.min(1, Math.hypot(J.x, J.y)), ang = mag > 0.03 ? (Math.round(Math.atan2(J.y, J.x) * 180 / Math.PI) + 360) % 360 : 0;
          rd.X.textContent = Math.round(J.x * 100); rd.Y.textContent = Math.round(J.y * 100);
          rd.ANGLE.textContent = ang + '°'; rd.POWER.textContent = Math.round(mag * 100) + '%';
          cmd.textContent = 'TX › J,' + Math.round(J.x * 100) + ',' + Math.round(J.y * 100);
        },
        release: function () { J.active = false; J.x = 0; J.y = 0; setKnob(); }
      };
    }
  };

  // ---------------------------------------------------------------------------------------
  // Dashboard
  // ---------------------------------------------------------------------------------------
  var GCOL = ['#22d3ee', '#a3e635', '#fbbf24', '#f472b6', '#a78bfa', '#fb923c'];
  var PINS = ['A1', 'A2', 'A3', 'A4', 'D1', 'D2', 'D3', 'D4', 'D5'];

  E.pages.dash = {
    mount: function (root) {
      var cfg = E.cfg, edit = false, sel = 0, tiles = [];
      var grid = h('div', { class: 'gauges' });
      var gridBox = h('div', { class: 'sc', style: 'flex:1;min-height:0;display:flex;flex-direction:column;gap:12px' }, grid);
      var formBox = h('div', null);
      var trend = h('div', { class: 'card', style: 'padding:10px 12px' });
      var cnt = E.chips([[2, 2], [3, 3], [4, 4], [6, 6]].map(function (x) { return [String(x[0]), x[1]]; }), cfg.dashN, function (n) { cfg.dashN = n; if (sel >= n) sel = n - 1; cnt.set(n); E.save(); build(); }, '');
      var editBtn = h('button', { type: 'button', class: 'pill cy', 'aria-pressed': 'false', onclick: function () { E.buzz(); edit = !edit; editBtn.classList.toggle('on', edit); editBtn.setAttribute('aria-pressed', edit); buildForm(); } },
        h('span', { html: E.icon('edit', 18) }), h('span', null, 'Edit'));

      function build() {
        grid.innerHTML = ''; tiles = [];
        for (var i = 0; i < cfg.dashN; i++) (function (i) {
          var gc = cfg.g[i], col = GCOL[i % GCOL.length], digital = gc.pin.charAt(0) === 'D';
          var t = { i: i, digital: digital };
          t.nm = h('div', { class: 'nm' }, gc.name || ('Gauge ' + (i + 1)));
          t.val = h('div', { class: 'val d' }, '-');
          t.unit = h('small', null, gc.unit || '');
          t.val.append(t.unit);
          var body;
          if (digital) {
            t.lamp = h('div', { class: 'lamp' });
            t.lampT = h('div', { class: 'd', style: 'text-align:center;font-weight:700;font-size:15px;margin-top:-52px;position:relative;color:#04101f' }, '');
            body = h('div', { style: 'height:84px' }, t.lamp, t.lampT);
          } else {
            var d = E.arc(50, 50, 40, 135, 405);
            t.ring = h('div', { style: 'position:relative;height:84px;display:flex;align-items:center;justify-content:center' });
            t.ring.innerHTML = '<svg viewBox="0 0 100 100" width="84" height="84" aria-hidden="true"><path d="' + d + '" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="9" stroke-linecap="round"/>' +
              '<path class="vp" d="' + d + '" pathLength="100" fill="none" stroke="' + col + '" stroke-width="9" stroke-linecap="round" stroke-dasharray="0 100"/></svg>';
            t.vp = t.ring.querySelector('.vp');
            body = t.ring;
          }
          t.rng = h('div', { class: 'rng' }, h('span', null, digital ? 'OFF' : E.fmt(E.num(gc.min, 0))), h('span', null, digital ? 'ON' : E.fmt(E.num(gc.max, 100))));
          var b = h('button', { type: 'button', class: 'gauge' + (i === sel ? ' sel' : ''), 'aria-label': (gc.name || 'Gauge') + ' ' + gc.pin,
            onclick: function () { E.buzz(); sel = i; build(); buildForm(); drawTrend(); } },
            h('div', { class: 'row' }, t.nm, h('span', { class: 'pn' }, gc.pin)), body, h('div', { style: 'text-align:center;margin-top:2px' }, t.val), t.rng);
          t.el = b; tiles.push(t); grid.append(b);
        })(i);
        paint();
      }

      function buildForm() {
        formBox.innerHTML = '';
        if (!edit) return;
        var gc = cfg.g[sel];
        var pc = E.chips(PINS.map(function (p) { return [p, p]; }), gc.pin, function (p) { gc.pin = p; pc.set(p); E.save(); build(); drawTrend(); }, '');
        formBox.append(h('div', { class: 'card form' },
          h('div', { class: 'lbl' }, 'Edit gauge ' + (sel + 1)),
          E.field('Name', gc.name, function (v) { gc.name = v; E.save(); tiles[sel] && (tiles[sel].nm.textContent = v || ('Gauge ' + (sel + 1))); }),
          E.field('Unit', gc.unit, function (v) { gc.unit = v; E.save(); tiles[sel] && (tiles[sel].unit.textContent = v); }, { max: 6 }),
          h('div', null, h('div', { class: 'lbl', style: 'margin-bottom:6px' }, 'Virtual pin  (A = analog, D = digital)'), pc.el),
          E.field('Min', String(gc.min), function (v) { gc.min = E.num(v, 0); E.save(); }, { numeric: true, max: 8 }),
          E.field('Max', String(gc.max), function (v) { gc.max = E.num(v, 100); E.save(); }, { numeric: true, max: 8 }),
          h('div', { class: 'hint' }, 'The ESP sends lines like ' + gc.pin + '=' + (gc.pin.charAt(0) === 'D' ? '1' : '23.4') + '. The gauge fills between Min and Max.')));
      }

      function paint() {
        var now = Date.now();
        tiles.forEach(function (t) {
          var gc = cfg.g[t.i], dv = E.data[gc.pin], fresh = dv && now - dv.t < 6000;
          t.el.classList.toggle('stale', !fresh);
          if (t.digital) {
            var on = fresh && dv.v >= 0.5;
            t.lamp.style.background = fresh ? (on ? 'radial-gradient(circle,#d9f99d,#a3e635)' : 'rgba(255,255,255,.10)') : 'rgba(255,255,255,.05)';
            t.lamp.style.boxShadow = on ? '0 0 26px rgba(163,230,53,.7)' : 'none';
            t.lampT.textContent = fresh ? (on ? 'ON' : 'OFF') : '';
            t.lampT.style.color = on ? '#04101f' : '#9aa8d0';
            t.val.firstChild.nodeValue = fresh ? (on ? '1' : '0') : '-';
          } else {
            var mn = E.num(gc.min, 0), mx = E.num(gc.max, 100); if (mx <= mn) mx = mn + 1;
            var f = fresh ? clamp((dv.v - mn) / (mx - mn), 0, 1) : 0;
            t.vp.setAttribute('stroke-dasharray', (f * 100).toFixed(1) + ' 100');
            t.val.firstChild.nodeValue = fresh ? E.fmt(dv.v) : '-';
          }
        });
      }

      function drawTrend() {
        var gc = cfg.g[sel], dv = E.data[gc.pin], col = GCOL[sel % GCOL.length];
        var pts = '', info = 'Waiting for ' + gc.pin + '=... from the ESP';
        if (dv && dv.hist.length > 1) {
          var mn = E.num(gc.min, 0), mx = E.num(gc.max, 100); if (mx <= mn) mx = mn + 1;
          var n = dv.hist.length;
          pts = dv.hist.map(function (v, i) { return (i * 300 / (n - 1)).toFixed(1) + ',' + (56 - clamp((v - mn) / (mx - mn), 0, 1) * 52).toFixed(1); }).join(' ');
          info = (gc.name || gc.pin) + ': last ' + n + ' values';
        }
        trend.innerHTML = '<div class="lbl" style="margin-bottom:6px">Trend · ' + E.esc(gc.pin) + '</div><svg viewBox="0 0 300 60" preserveAspectRatio="none" width="100%" height="60"><line x1="0" y1="30" x2="300" y2="30" stroke="rgba(255,255,255,.08)"/>' +
          '<polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><div class="hint" style="margin-top:4px">' + E.esc(info) + '</div>';
      }

      gridBox.append(formBox, trend);
      root.append(h('div', { class: 'page' },
        pageHead('Dashboard', 'Live data', '#a3e635', editBtn),
        h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Gauges shown'), cnt.el),
        gridBox));
      build(); buildForm(); drawTrend();
      var n = 0;
      return { update: function () { paint(); if ((n++ % 5) === 0) drawTrend(); } };
    }
  };

  // ---------------------------------------------------------------------------------------
  // Switches and sliders
  // ---------------------------------------------------------------------------------------
  E.ui = E.ui || { sw: [false, false, false, false, false, false, false, false], sl: [60, 35, 80, 50] };

  E.pages.switches = {
    mount: function (root) {
      var cfg = E.cfg, ui = E.ui, edit = false, sel = { t: 'sw', i: 0 };
      var swBox = h('div', { class: 'sws' }), slBox = h('div', { style: 'display:flex;flex-direction:column;gap:10px' }), formBox = h('div'), logEl = h('div', { class: 'log' }, 'IDLE');
      function sent(line) { logEl.textContent = 'TX › ' + line; }
      var body = h('div', { class: 'sc', style: 'flex:1;min-height:0;display:flex;flex-direction:column;gap:12px' }, swBox, slBox, formBox);
      var nSw = E.chips([2, 4, 6, 8].map(function (n) { return [String(n), n]; }), cfg.swN, function (n) { cfg.swN = n; nSw.set(n); E.save(); build(); }, '');
      var nSl = E.chips([0, 1, 2, 3, 4].map(function (n) { return [String(n), n]; }), cfg.slN, function (n) { cfg.slN = n; nSl.set(n); E.save(); build(); }, '');
      var editBtn = h('button', { type: 'button', class: 'pill vi', 'aria-pressed': 'false', onclick: function () { E.buzz(); edit = !edit; editBtn.classList.toggle('on', edit); editBtn.setAttribute('aria-pressed', edit); build(); buildForm(); } },
        h('span', { html: E.icon('edit', 18) }), h('span', null, 'Edit'));
      var allOff = h('button', { type: 'button', class: 'pill rd', onclick: function () {
        E.buzz();
        for (var i = 0; i < cfg.swN; i++) { ui.sw[i] = false; (function (i) { setTimeout(function () { E.send('V' + cfg.sw[i].pin + '=0'); }, i * 25); })(i); }
        sent('ALL V=0'); build();
      } }, h('span', { html: E.icon('power', 18) }), h('span', null, 'All off'));

      function build() {
        swBox.innerHTML = ''; slBox.innerHTML = '';
        for (var i = 0; i < cfg.swN; i++) (function (i) {
          var c = cfg.sw[i];
          var tg = h('span', { class: 'tg' + (ui.sw[i] ? ' on' : '') }, h('i'));
          var b = h('button', { type: 'button', class: 'sw' + (ui.sw[i] ? ' on' : '') + (edit && sel.t === 'sw' && sel.i === i ? ' sel' : ''), role: 'switch', 'aria-checked': !!ui.sw[i], 'aria-label': c.name,
            onclick: function () {
              E.buzz();
              if (edit) { sel = { t: 'sw', i: i }; build(); buildForm(); return; }
              ui.sw[i] = !ui.sw[i];
              var line = 'V' + c.pin + '=' + (ui.sw[i] ? 1 : 0);
              E.send(line); sent(line); build();
            } },
            h('span', { style: 'min-width:0' }, h('div', { class: 'nm' }, c.name || ('Switch ' + (i + 1))), h('div', { class: 'pn' }, 'V' + c.pin)), tg);
          swBox.append(b);
        })(i);
        for (var j = 0; j < cfg.slN; j++) (function (j) {
          var c = cfg.sl[j], vv = h('span', { class: 'vv' }, ui.sl[j] + '%');
          var send = E.throttle(function () { var line = 'V' + c.pin + '=' + ui.sl[j]; E.send(line); sent(line); }, 60);
          var s = E.slider({ max: 100, value: ui.sl[j], color: ['#22d3ee', '#a3e635', '#fbbf24', '#f472b6'][j], aria: c.name,
            onInput: function (v) { ui.sl[j] = v; vv.textContent = v + '%'; if (!edit) send(); }, onEnd: function () { if (!edit) send.flush(); } });
          var top = h('button', { type: 'button', class: 'top', style: 'display:flex;justify-content:space-between;align-items:baseline;width:100%;margin-bottom:8px;text-align:left',
            onclick: function () { if (edit) { sel = { t: 'sl', i: j }; build(); buildForm(); } } },
            h('span', { class: 'nm' }, c.name || ('Slider ' + (j + 1)), h('span', { class: 'pn m', style: 'margin-left:8px;font-size:10px;color:#9aa8d0' }, 'V' + c.pin)), vv);
          var box = h('div', { class: 'sl', style: edit && sel.t === 'sl' && sel.i === j ? 'border-color:#fff' : '' }, top, s.el);
          slBox.append(box);
        })(j);
      }

      function buildForm() {
        formBox.innerHTML = '';
        if (!edit) return;
        var c = sel.t === 'sw' ? cfg.sw[sel.i] : cfg.sl[sel.i];
        formBox.append(h('div', { class: 'card form' },
          h('div', { class: 'lbl' }, 'Edit ' + (sel.t === 'sw' ? 'switch ' : 'slider ') + (sel.i + 1)),
          E.field('Name', c.name, function (v) { c.name = v; E.save(); }),
          E.field('Pin', String(c.pin), function (v) { var n = parseInt(v, 10); if (isFinite(n) && n >= 0 && n < 100) { c.pin = n; E.save(); } }, { numeric: true, max: 2 }),
          h('div', { class: 'hint' }, 'The ESP gets V' + c.pin + '=' + (sel.t === 'sw' ? '0 or 1' : '0 to 100') + '. Tap another control above to edit it, then tap Edit again to finish.')));
      }

      root.append(h('div', { class: 'page' },
        pageHead('Switches', 'On / off and sliders', '#22d3ee', h('div', { style: 'display:flex;gap:8px' }, allOff, editBtn)),
        h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Switches'), nSw.el),
        h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Sliders'), nSl.el),
        body, logEl));
      build();
      return {};
    }
  };
})();
