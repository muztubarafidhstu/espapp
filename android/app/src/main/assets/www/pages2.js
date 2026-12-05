'use strict';
/* ESP Control: servo arm, radar, stepper. */
(function () {
  var E = window.E, h = E.h, clamp = E.clamp;

  function pageHead(title, sub, color, right) {
    return h('div', { class: 'ph' },
      h('div', null, h('h1', { class: 'd' }, title), h('div', { class: 'sub', style: 'color:' + color }, sub)),
      right || null);
  }

  // ---------------------------------------------------------------------------------------
  // Servo arm
  // ---------------------------------------------------------------------------------------
  var SVNAMES = ['Base', 'Shoulder', 'Elbow', 'Wrist', 'Gripper', 'Aux'];
  var SVCOL = ['#22d3ee', '#a3e635', '#fbbf24', '#f472b6', '#a78bfa', '#fb923c'];

  E.pages.servo = {
    mount: function (root) {
      var cfg = E.cfg, rows = [], lastSent = 'READY';
      var arm = h('div', { class: 'arm card' });
      var list = h('div', { class: 'sc', style: 'flex:1;min-height:0;display:flex;flex-direction:column;gap:10px' });
      var logEl = h('div', { class: 'log' }, 'READY');
      var cnt = E.chips([1, 2, 3, 4, 5, 6].map(function (n) { return [String(n), n]; }), cfg.svN, function (n) { cfg.svN = n; cnt.set(n); E.save(); build(); }, 'gr');
      var center = h('button', { type: 'button', class: 'pill gr', onclick: function () {
        E.buzz();
        for (var i = 0; i < cfg.svN; i++) (function (i) {
          cfg.sv[i] = 90; if (rows[i]) rows[i].s.set(90);
          setTimeout(function () { sendOne(i); }, i * 30);
        })(i);
        E.save(); drawArm(); lastSent = 'CENTER 90'; logEl.textContent = 'TX › ' + lastSent;
      } }, h('span', { html: E.icon('servo', 18) }), h('span', null, 'Center all'));

      function sendOne(i) { var line = 'S' + (i + 1) + '=' + cfg.sv[i]; E.send(line); logEl.textContent = 'TX › ' + line; }

      function build() {
        list.innerHTML = ''; rows = [];
        for (var i = 0; i < cfg.svN; i++) (function (i) {
          var vv = h('span', { class: 'vv' }, cfg.sv[i] + '°');
          var send = E.throttle(function () { sendOne(i); }, 40);
          var s = E.slider({ max: 180, value: cfg.sv[i], color: SVCOL[i], aria: SVNAMES[i] + ' angle',
            onInput: function (v) { cfg.sv[i] = v; vv.textContent = v + '°'; drawArm(); send(); E.save(); }, onEnd: function () { send.flush(); } });
          rows.push({ s: s, vv: vv });
          list.append(h('div', { class: 'sl' },
            h('div', { class: 'top' }, h('span', { class: 'nm' }, (i + 1) + '. ' + SVNAMES[i], h('span', { class: 'm', style: 'margin-left:8px;font-size:10px;color:#9aa8d0' }, 'S' + (i + 1))), vv), s.el));
        })(i);
        drawArm();
      }

      function drawArm() {
        var n = cfg.svN, base = cfg.sv[0];
        var x = 175, y = 150, ang = -90, svg = '';
        svg += '<rect x="120" y="158" width="110" height="10" rx="5" fill="rgba(255,255,255,.14)"/>';
        svg += '<g transform="translate(300 52)"><circle r="26" fill="rgba(52,211,153,.10)" stroke="rgba(52,211,153,.5)" stroke-width="1.5"/>' +
          '<line x1="0" y1="0" x2="' + (22 * Math.cos((base - 90 - 90) * Math.PI / 180)).toFixed(1) + '" y2="' + (22 * Math.sin((base - 90 - 90) * Math.PI / 180)).toFixed(1) + '" stroke="#34d399" stroke-width="3" stroke-linecap="round"/>' +
          '<text y="42" text-anchor="middle" font-size="10" fill="#9aa8d0" font-family="monospace">BASE ' + base + '°</text></g>';
        var d = 'M' + x + ' ' + y, joints = '<circle cx="' + x + '" cy="' + y + '" r="9" fill="#0b1226" stroke="' + SVCOL[0] + '" stroke-width="3"/>';
        for (var j = 1; j < n; j++) {
          ang += (cfg.sv[j] - 90);
          var len = j === n - 1 && n > 2 ? 34 : 56;
          x += len * Math.cos(ang * Math.PI / 180); y += len * Math.sin(ang * Math.PI / 180);
          d += ' L' + x.toFixed(1) + ' ' + y.toFixed(1);
          joints += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (j === n - 1 ? 7 : 8) + '" fill="#0b1226" stroke="' + SVCOL[j] + '" stroke-width="3"/>';
        }
        svg += '<path d="' + d + '" fill="none" stroke="url(#armG)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>' + joints;
        arm.innerHTML = '<svg viewBox="0 0 350 190" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><linearGradient id="armG" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#a78bfa"/></linearGradient></defs>' + svg +
          (n === 1 ? '<text x="175" y="110" text-anchor="middle" font-size="12" fill="#9aa8d0">Servo 1 is the base. Add more servos to draw the arm.</text>' : '') + '</svg>';
      }

      root.append(h('div', { class: 'page' },
        pageHead('Servo Arm', 'Joint control', '#34d399', center),
        arm,
        h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Servos'), cnt.el),
        list, logEl));
      build();
      return {};
    }
  };

  // ---------------------------------------------------------------------------------------
  // Radar
  // ---------------------------------------------------------------------------------------
  E.pages.radar = {
    mount: function (root) {
      var cfg = E.cfg, raf = 0, alive = true;
      var cv = h('canvas', { 'aria-label': 'Radar display' });
      var rd = {};
      var reads = h('div', { class: 'rds' }, [['ANGLE', '#22d3ee'], ['DISTANCE', '#a3e635'], ['NEAREST', '#fbbf24']].map(function (r) {
        var b = h('b', { style: 'color:' + r[1] }, '-'); rd[r[0]] = b;
        return h('div', { class: 'card' }, h('span', { class: 'lbl' }, r[0]), b);
      }));
      var rng = E.chips([50, 100, 200, 400].map(function (n) { return [n + ' cm', n]; }), cfg.range, function (n) { cfg.range = n; rng.set(n); E.save(); }, 'gr');
      var clear = h('button', { type: 'button', class: 'pill gr', onclick: function () { E.buzz(); E.radar.pts = []; E.radar.a = null; E.radar.d = null; } },
        h('span', { html: E.icon('trash', 18) }), h('span', null, 'Clear'));
      root.append(h('div', { class: 'page' },
        pageHead('Radar', 'Ultrasonic sweep', '#34d399', clear),
        h('div', { class: 'radarwrap' }, cv), reads,
        h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Range'), rng.el),
        h('div', { class: 'hint' }, 'The ESP sends RAD,angle,cm. 0° is to the right and 90° is straight up, so a 0 to 180° servo sweeps the top half.')));

      function draw() {
        if (!alive) return;
        raf = requestAnimationFrame(draw);
        var dpr = window.devicePixelRatio || 1, w = cv.clientWidth, hgt = cv.clientHeight;
        if (!w || !hgt) return;
        if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); }
        var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
        var R = w / 2 - 10, cx = w / 2, cy = hgt / 2, now = Date.now(), range = cfg.range;
        c.clearRect(0, 0, w, hgt);
        var bg = c.createRadialGradient(cx, cy, 0, cx, cy, R);
        bg.addColorStop(0, 'rgba(16,185,129,.22)'); bg.addColorStop(1, 'rgba(6,24,38,.92)');
        c.fillStyle = bg; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(52,211,153,.38)'; c.lineWidth = 1; c.fillStyle = 'rgba(167,243,208,.7)'; c.font = '10px ui-monospace,monospace';
        for (var k = 1; k <= 4; k++) {
          c.beginPath(); c.arc(cx, cy, R * k / 4, 0, Math.PI * 2); c.stroke();
          c.fillText(Math.round(range * k / 4), cx + 3, cy - R * k / 4 + 11);
        }
        for (var a = 0; a < 360; a += 45) {
          c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + R * Math.cos(a * Math.PI / 180), cy - R * Math.sin(a * Math.PI / 180)); c.stroke();
        }
        var pts = E.radar.pts, near = null;
        for (var i = 0; i < pts.length; i++) {
          var p = pts[i], age = now - p.t;
          if (age > 4000) continue;
          var al = 1 - age / 4000, over = p.d > range, rr = Math.min(p.d, range) / range * R;
          if (p.d <= 0) continue;
          var x = cx + rr * Math.cos(p.a * Math.PI / 180), y = cy - rr * Math.sin(p.a * Math.PI / 180);
          c.fillStyle = over ? 'rgba(148,163,184,' + (al * 0.6).toFixed(2) + ')' : 'rgba(163,230,53,' + al.toFixed(2) + ')';
          c.beginPath(); c.arc(x, y, over ? 2.5 : 4, 0, Math.PI * 2); c.fill();
          if (age < 3000 && (near == null || p.d < near.d)) near = p;
        }
        var cur = E.radar;
        if (cur.a != null && now - cur.t < 4000) {
          var ex = cx + R * Math.cos(cur.a * Math.PI / 180), ey = cy - R * Math.sin(cur.a * Math.PI / 180);
          var lg = c.createLinearGradient(cx, cy, ex, ey);
          lg.addColorStop(0, 'rgba(34,211,238,0)'); lg.addColorStop(1, 'rgba(34,211,238,.95)');
          c.strokeStyle = lg; c.lineWidth = 3; c.lineCap = 'round';
          c.beginPath(); c.moveTo(cx, cy); c.lineTo(ex, ey); c.stroke(); c.lineCap = 'butt';
        } else {
          c.fillStyle = 'rgba(154,168,208,.9)'; c.font = '12px system-ui,sans-serif'; c.textAlign = 'center';
          c.fillText('Waiting for RAD,angle,cm', cx, cy + R * 0.45); c.textAlign = 'left';
        }
        c.fillStyle = '#22d3ee'; c.beginPath(); c.arc(cx, cy, 4, 0, Math.PI * 2); c.fill();
        var live = cur.a != null && now - cur.t < 4000;
        rd.ANGLE.textContent = live ? Math.round(cur.a) + '°' : '-';
        rd.DISTANCE.textContent = live ? Math.round(cur.d) + ' cm' : '-';
        rd.NEAREST.innerHTML = near ? Math.round(near.d) + ' cm<small style="font-size:11px;color:#9aa8d0"> @ ' + Math.round(near.a) + '°</small>' : '-';
      }
      raf = requestAnimationFrame(draw);
      return { destroy: function () { alive = false; cancelAnimationFrame(raf); } };
    }
  };

  // ---------------------------------------------------------------------------------------
  // Stepper
  // ---------------------------------------------------------------------------------------
  E.ui = E.ui || {};
  E.ui.stEn = E.ui.stEn !== false;

  E.sendStepperCfg = function () {
    var s = E.cfg.st;
    E.send(['ST,CFG', s.spr, s.micro, s.rpm, s.acc, s.inv ? 1 : 0, s.hold ? 1 : 0].join(','), 'nt');
  };

  E.pages.stepper = {
    mount: function (root) {
      var cfg = E.cfg, S = cfg.st, logEl = h('div', { class: 'log' }, 'ST,STOP');
      function say(line) { logEl.textContent = 'TX › ' + line; }
      var sendCfg = E.throttle(function () { E.sendStepperCfg(); say(['ST,CFG', S.spr, S.micro, S.rpm, S.acc, S.inv ? 1 : 0, S.hold ? 1 : 0].join(',')); }, 250);
      function touched() { cfg.stTouched = true; E.save(); sendCfg(); derived(); }

      // motor on/off
      var en = h('button', { type: 'button', class: 'pill rd', 'aria-pressed': 'true', onclick: function () {
        E.buzz(); E.ui.stEn = !E.ui.stEn; paintEn(); var line = 'ST,EN,' + (E.ui.stEn ? 1 : 0); E.send(line); say(line);
      } }, h('span', { html: E.icon('power', 18) }), h('span', null, 'Motor ON'));
      function paintEn() { en.classList.toggle('on', E.ui.stEn); en.setAttribute('aria-pressed', E.ui.stEn); en.lastChild.textContent = E.ui.stEn ? 'Motor ON' : 'Motor OFF'; }

      // dial
      var ticks = '';
      for (var i = 0; i < 72; i++) {
        var a = (i * 5 - 90) * Math.PI / 180, r1 = i % 6 === 0 ? 80 : 88;
        ticks += '<line x1="' + (110 + r1 * Math.cos(a)).toFixed(1) + '" y1="' + (110 + r1 * Math.sin(a)).toFixed(1) + '" x2="' + (110 + 96 * Math.cos(a)).toFixed(1) + '" y2="' + (110 + 96 * Math.sin(a)).toFixed(1) + '" stroke="rgba(255,255,255,' + (i % 6 === 0 ? '.5' : '.22') + ')" stroke-width="1.5"/>';
      }
      var dial = h('div', { class: 'dial card' });
      var dialSvg = h('div'); dialSvg.innerHTML = '<svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="100" fill="rgba(251,113,133,.06)" stroke="rgba(255,255,255,.18)" stroke-width="2"/>' + ticks +
        '<g id="needle"><line x1="110" y1="110" x2="110" y2="30" stroke="#fb7185" stroke-width="5" stroke-linecap="round"/><circle cx="110" cy="26" r="7" fill="#fb7185"/></g><circle cx="110" cy="110" r="10" fill="#0b1226" stroke="#fb7185" stroke-width="3"/></svg>';
      var needle = dialSvg.querySelector('#needle');
      var rAng = h('div', { class: 'big' }, '-'), rTurns = h('b', null, '-'), rSteps = h('b', null, '-'), rDir = h('b', null, '-');
      dial.append(dialSvg.firstChild, h('div', { class: 'sread' }, h('div', { class: 'lbl' }, 'ANGLE'), rAng,
        h('div', { class: 'kv' }, h('span', null, 'Turns'), rTurns), h('div', { class: 'kv' }, h('span', null, 'Steps'), rSteps), h('div', { class: 'kv' }, h('span', null, 'State'), rDir)));

      // jog
      function jogBtn(label, icon, dir) {
        var b = h('button', { type: 'button', 'aria-label': label, html: E.icon(icon, 26) + '<span>' + label + '</span>' });
        var id = 'stjog';
        E.pressable(b, function () {
          if (!E.ui.stEn) { E.toast('The motor is switched off. Tap Motor ON first.'); return; }
          b.classList.add('on');
          E.startHold(id, function () { var line = 'ST,RUN,' + (dir * S.rpm); E.send(line); say(line); });
          E.onHoldStop(id, function () { E.send('ST,STOP', 'nt'); say('ST,STOP'); });
        }, function () { b.classList.remove('on'); E.stopHold(id); });
        return b;
      }
      var stop = h('button', { type: 'button', class: 'stp', html: E.icon('stop', 24) + '<span>STOP</span>', onclick: function () { E.buzz(); E.stopHold('stjog', true); E.send('ST,STOP'); say('ST,STOP'); } });
      var jog = h('div', { class: 'jog' }, jogBtn('CCW', 'ccw', -1), stop, jogBtn('CW', 'cw', 1));

      // move / goto / zero
      var moveIn = h('input', { class: 'in', type: 'text', inputmode: 'decimal', value: String(S.move), maxlength: 7, 'aria-label': 'Degrees to move' });
      var goIn = h('input', { class: 'in', type: 'text', inputmode: 'decimal', value: String(S.go), maxlength: 7, 'aria-label': 'Go to degrees' });
      moveIn.addEventListener('input', function () { moveIn.value = moveIn.value.replace(/[^0-9.]/g, ''); S.move = E.num(moveIn.value, 0); E.save(); mc.set(S.move); });
      goIn.addEventListener('input', function () { goIn.value = goIn.value.replace(/[^0-9.\-]/g, ''); S.go = E.num(goIn.value, 0); E.save(); });
      var mc = E.chips([1, 10, 45, 90, 180, 360].map(function (n) { return [n + '°', n]; }), S.move, function (n) { S.move = n; moveIn.value = String(n); mc.set(n); E.save(); }, 'rd');
      function needEn() { if (!E.ui.stEn) { E.toast('The motor is switched off. Tap Motor ON first.'); return true; } return false; }
      function doMove(sg) { if (needEn()) return; var d = Math.abs(E.num(moveIn.value, 0)) * sg; if (!d) return; var line = 'ST,MOVE,' + d; E.send(line); say(line); }
      var moveCard = h('div', { class: 'card form' },
        h('div', { class: 'lbl' }, 'Move by degrees'),
        h('div', { class: 'fr' }, moveIn,
          h('button', { type: 'button', class: 'btn', 'aria-label': 'Move counter-clockwise', html: E.icon('ccw', 18) + 'CCW', onclick: function () { E.buzz(); doMove(-1); } }),
          h('button', { type: 'button', class: 'btn', 'aria-label': 'Move clockwise', html: E.icon('cw', 18) + 'CW', onclick: function () { E.buzz(); doMove(1); } })),
        mc.el,
        h('div', { class: 'lbl', style: 'margin-top:4px' }, 'Go to angle'),
        h('div', { class: 'fr' }, goIn,
          h('button', { type: 'button', class: 'btn pr', onclick: function () { E.buzz(); if (needEn()) return; var line = 'ST,GOTO,' + E.num(goIn.value, 0); E.send(line); say(line); } }, 'Go'),
          h('button', { type: 'button', class: 'btn', onclick: function () { E.buzz(); var line = 'ST,ZERO'; E.send(line); say(line); E.stp.deg = E.stp.deg == null ? null : 0; } }, 'Zero')));

      // settings
      var sprIn = h('input', { class: 'in', type: 'text', inputmode: 'numeric', value: String(S.spr), maxlength: 5, 'aria-label': 'Steps per revolution' });
      var sprC = E.chips([200, 400, 2048].map(function (n) { return [String(n), n]; }), S.spr, function (n) { S.spr = n; sprIn.value = String(n); sprC.set(n); touched(); }, 'rd');
      sprIn.addEventListener('input', function () { sprIn.value = sprIn.value.replace(/[^0-9]/g, ''); S.spr = Math.max(1, parseInt(sprIn.value, 10) || 200); sprC.set(S.spr); touched(); });
      var micC = E.chips([1, 2, 4, 8, 16, 32].map(function (n) { return [n === 1 ? 'Full' : '1/' + n, n]; }), S.micro, function (n) { S.micro = n; micC.set(n); touched(); }, 'rd');
      var rpmV = h('b', { class: 'm' }), rpmS = h('div', { class: 'hint' }), accV = h('b', { class: 'm' }), accS = h('div', { class: 'hint' }), der = h('div', { class: 'hint' });
      var rpm = E.slider({ max: 300, value: S.rpm, color: '#fb7185', aria: 'Speed in rpm', onInput: function (v) { S.rpm = Math.max(1, v); touched(); } });
      var acc = E.slider({ max: 1000, value: S.acc, color: '#fb923c', aria: 'Acceleration in rpm per second', onInput: function (v) { S.acc = Math.max(10, v); touched(); } });
      function derived() {
        var tot = S.spr * S.micro;
        rpmV.textContent = S.rpm + ' rpm'; rpmS.textContent = Math.round(S.rpm * tot / 60) + ' steps/s · ' + (S.rpm * 6) + '°/s';
        accV.textContent = S.acc + ' rpm/s'; accS.textContent = '0 → ' + S.rpm + ' rpm in ' + (S.rpm / S.acc).toFixed(2) + ' s';
        der.textContent = tot + ' microsteps per turn · ' + (360 / tot).toFixed(4) + '° per step. Microstep here must match the MS pins on the driver.';
      }
      var tInv = E.toggle('Invert direction', 'Flip CW and CCW if the wiring turns the wrong way', S.inv, function (v) { S.inv = v; touched(); }, 'rd');
      var tHold = E.toggle('Hold torque when idle', 'Keep the coils powered so the shaft stays put', S.hold, function (v) { S.hold = v; touched(); }, 'rd');
      var setCard = h('div', { class: 'card form' },
        h('div', { class: 'lbl' }, 'Motor settings'),
        h('div', { class: 'fr' }, h('label', { style: 'width:auto' }, 'Steps per turn'), sprIn), sprC.el,
        h('div', { class: 'lbl', style: 'margin-top:2px' }, 'Microstep'), micC.el,
        h('div', null, h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Speed'), rpmV), rpm.el, rpmS),
        h('div', null, h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Acceleration'), accV), acc.el, accS),
        tInv.el, tHold.el, der);

      root.append(h('div', { class: 'page' }, pageHead('Stepper', 'Precision motor', '#fb7185', en),
        h('div', { class: 'sc', style: 'flex:1;min-height:0;display:flex;flex-direction:column;gap:12px' }, dial, jog, moveCard, setCard), logEl));
      paintEn(); derived();
      return {
        update: function () {
          var s = E.stp, fresh = s.deg != null && Date.now() - s.t < 4000;
          if (s.deg == null) { rAng.textContent = '-'; rTurns.textContent = '-'; rSteps.textContent = '-'; rDir.textContent = 'no data'; return; }
          var ang = ((s.deg % 360) + 360) % 360;
          needle.setAttribute('transform', 'rotate(' + ang.toFixed(1) + ' 110 110)');
          rAng.textContent = ang.toFixed(1) + '°';
          rTurns.textContent = Math.trunc(s.deg / 360);
          rSteps.textContent = Math.round(s.deg / 360 * S.spr * S.micro);
          var moving = fresh && s.dir !== 0 && Date.now() - s.t < 500;
          rDir.textContent = !fresh ? 'no data' : (moving ? (s.dir > 0 ? 'CW' : 'CCW') : (!E.ui.stEn ? 'FREE' : (S.hold ? 'HOLD' : 'IDLE')));
        },
        release: function () { /* stop commands come from the hold */ }
      };
    }
  };
})();
