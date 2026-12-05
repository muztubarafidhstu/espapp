'use strict';
/* ESP Control: core. State, saved settings, the link to the phone's Bluetooth/Wi-Fi, ping, navigation, shared widgets. */
(function () {
  var A = window.Android || null;
  var E = (window.E = {});
  E.pages = {};
  var NS = 'http://www.w3.org/2000/svg';

  // ---------------------------------------------------------------------------------------
  // small helpers
  // ---------------------------------------------------------------------------------------
  var clamp = (E.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); });
  E.num = function (v, d) { var x = parseFloat(v); return isFinite(x) ? x : d; };
  E.$ = function (s, r) { return (r || document).querySelector(s); };
  E.esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  E.h = function h(tag, a) {
    var e = document.createElement(tag);
    if (a) {
      for (var k in a) {
        var v = a[k];
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k === 'style') e.style.cssText = v;
        else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    var kids = [].slice.call(arguments, 2);
    (function add(list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c == null || c === false) continue;
        if (Array.isArray(c)) add(c);
        else e.append(c.nodeType ? c : document.createTextNode(String(c)));
      }
    })(kids);
    return e;
  };
  var h = E.h;

  var ICON = {
    buttons: 'M6 12h4M8 10v4M15 11h.01M18 13h.01M17.3 5H6.7a4 4 0 0 0-3.9 3.1l-1.7 7.2A2.5 2.5 0 0 0 5.6 17.5L7 15.5h10l1.4 2a2.5 2.5 0 0 0 4.5-2.2l-1.7-7.2A4 4 0 0 0 17.3 5z',
    joystick: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
    dash: 'M12 14l4-4M3.3 17a9.5 9.5 0 1 1 17.4 0',
    switches: 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7zM8 14a2 2 0 1 0 0-4a2 2 0 0 0 0 4z',
    servo: 'M4 20h8M8 20v-6l7-7M15 7l3 3M15 4l5 5',
    radar: 'M12 12L19 5M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5',
    stepper: 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
    gear: 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z',
    bt: 'M7 7l10 10-5 5V2l5 5L7 17',
    wifi: 'M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 20h.01M2 9a15 15 0 0 1 20 0',
    up: 'M12 19V5M5 12l7-7 7 7',
    down: 'M12 5v14M19 12l-7 7-7-7',
    left: 'M19 12H5M12 5l-7 7 7 7',
    right: 'M5 12h14M12 5l7 7-7 7',
    stop: 'M7 7h10v10H7z',
    bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z',
    horn: 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
    bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
    cw: 'M23 4v6h-6M20.49 15a9 9 0 1 1-2.13-9.36L23 10',
    ccw: 'M1 4v6h6M3.51 15a9 9 0 1 0 2.13-9.36L1 10',
    tune: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M9 13.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5',
    edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    close: 'M18 6L6 18M6 6l12 12',
    back: 'M19 12H5M12 5l-7 7 7 7',
    chev: 'M9 6l6 6-6 6',
    copy: 'M9 9h10v10H9zM5 15V5h10',
    term: 'M4 17l6-6-6-6M12 19h8',
    book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
    phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z',
    chat: 'M21 11.5a8.4 8.4 0 0 1-12.6 7.2L3 20l1.4-5.2A8.4 8.4 0 1 1 21 11.5z',
    send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
    trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
    scan: 'M3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4M7 12h10',
    power: 'M12 2v10M18.4 6.6a9 9 0 1 1-12.8 0'
  };
  E.icon = function (name, size) {
    var s = size || 22;
    return '<svg class="ic" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" aria-hidden="true"><path d="' + ICON[name] + '"/></svg>';
  };

  // ---------------------------------------------------------------------------------------
  // saved settings
  // ---------------------------------------------------------------------------------------
  var store = {
    get: function (k) { try { return A ? A.getPref(k) : (localStorage.getItem('espc_' + k) || ''); } catch (e) { return ''; } },
    set: function (k, v) { try { if (A) A.setPref(k, v); else localStorage.setItem('espc_' + k, v); } catch (e) { /* ignore */ } }
  };

  function defaults() {
    return {
      v: 1, board: 'esp32', link: 'classic', wifi: '192.168.4.1:81', last: null,
      acc: 60, dec: 50, gear: 3, rate: 10, vib: true, awake: true,
      dashN: 4,
      g: [
        { name: 'Temp', unit: '°C', pin: 'A1', min: 0, max: 60 },
        { name: 'Humidity', unit: '%', pin: 'A2', min: 0, max: 100 },
        { name: 'Voltage', unit: 'V', pin: 'A3', min: 0, max: 12 },
        { name: 'Rain', unit: '', pin: 'D2', min: 0, max: 1 },
        { name: 'Light', unit: '%', pin: 'A4', min: 0, max: 100 },
        { name: 'Door', unit: '', pin: 'D1', min: 0, max: 1 }
      ],
      swN: 6, slN: 2,
      sw: [{ name: 'Water pump', pin: 1 }, { name: 'Cooling fan', pin: 2 }, { name: 'Headlights', pin: 3 }, { name: 'LED strip', pin: 4 },
        { name: 'Buzzer', pin: 5 }, { name: 'Motor driver', pin: 6 }, { name: 'Auto mode', pin: 7 }, { name: 'Aux relay', pin: 8 }],
      sl: [{ name: 'Fan speed', pin: 11 }, { name: 'LED brightness', pin: 12 }, { name: 'Pump power', pin: 13 }, { name: 'Motor limit', pin: 14 }],
      svN: 4, sv: [90, 90, 90, 90, 90, 90],
      range: 200,
      stTouched: false,
      st: { spr: 200, micro: 16, rpm: 40, acc: 150, inv: false, hold: true, move: 90, go: 180 }
    };
  }
  function merge(d, s) {
    if (Array.isArray(d)) return Array.isArray(s) ? d.map(function (x, i) { return i < s.length ? merge(x, s[i]) : x; }) : d;
    if (d && typeof d === 'object') {
      var o = {};
      for (var k in d) o[k] = (s && typeof s === 'object' && k in s) ? merge(d[k], s[k]) : d[k];
      return o;
    }
    if (d === null) return (s && typeof s === 'object') ? s : d;
    return typeof s === typeof d ? s : d;
  }
  function load() {
    var raw = store.get('cfg'), saved = null;
    try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
    return merge(defaults(), saved);
  }
  E.cfg = load();
  var saveT = null;
  E.save = function () {
    clearTimeout(saveT);
    saveT = setTimeout(function () { store.set('cfg', JSON.stringify(E.cfg)); }, 250);
  };
  E.resetCfg = function () { E.cfg = defaults(); store.set('cfg', JSON.stringify(E.cfg)); };

  // ---------------------------------------------------------------------------------------
  // boards and links
  // ---------------------------------------------------------------------------------------
  E.board = function () { return (window.BOARDS && window.BOARDS.boards[E.cfg.board]) || { title: 'ESP32', classic: true, pins: {}, avoid: [], notes: '' }; };
  E.linkLabel = { classic: 'Bluetooth Classic', ble: 'Bluetooth LE', wifi: 'Wi-Fi' };
  E.linkShort = { classic: 'BT', ble: 'BLE', wifi: 'WIFI' };
  E.fixLink = function () {
    if (!E.board().classic && E.cfg.link === 'classic') E.cfg.link = 'ble';
  };
  E.fixLink();

  // ---------------------------------------------------------------------------------------
  // terminal log
  // ---------------------------------------------------------------------------------------
  E.logs = [];
  E.showPing = false;
  E.log = function (dir, text, quiet) {
    if (quiet && !E.showPing) return;
    var last = E.logs[E.logs.length - 1];
    if (last && last.dir === dir && last.text === text) { last.n++; last.t = Date.now(); }
    else { E.logs.push({ dir: dir, text: text, n: 1, t: Date.now() }); if (E.logs.length > 300) E.logs.shift(); }
    if (E.logHook) E.logHook();
  };

  // ---------------------------------------------------------------------------------------
  // connection
  // ---------------------------------------------------------------------------------------
  E.conn = { state: 'idle', kind: '', name: '', msg: '' };
  E.devs = new Map();
  E.scanning = false;
  E.bleAll = false;
  E.rssi = null;
  E.lat = null;
  E.latHist = [];
  E.lastPong = 0;
  var pending = null, pingT = null, lastNeed = 0;

  E.connected = function () { return E.conn.state === 'connected'; };

  E.toast = function (msg, bad) {
    var t = E.$('#toast');
    t.textContent = msg;
    t.className = 'show' + (bad ? ' err' : '');
    clearTimeout(E.toast._t);
    E.toast._t = setTimeout(function () { t.className = ''; }, bad ? 5200 : 2600);
  };

  E.needConn = function () {
    var n = Date.now();
    if (n - lastNeed > 5000) { lastNeed = n; E.toast('Not connected. Tap the chip at the top to connect.'); }
  };

  /** Send one command line to the ESP. Returns true if it went out.
      mode 'ping': not shown in the terminal (unless asked), no warning.  mode 'nt': shown, but no "not connected" warning. */
  E.send = function (line, mode) {
    if (!E.connected() || !A) { if (!mode) E.needConn(); return false; }
    E.log('tx', line, mode === 'ping');
    try { A.send(line); } catch (e) { return false; }
    return true;
  };

  E.buzz = function () { if (E.cfg.vib && A && A.vibrate) { try { A.vibrate(14); } catch (e) { /* ignore */ } } };

  E.scan = function () {
    if (!A) return;
    E.devs.clear();
    E.scanning = true;
    E.scanNote = '';
    var mode = E.cfg.link === 'classic' ? 'classic' : (E.bleAll ? 'ble-all' : 'ble');
    A.scan(mode);
    E.sheetRefresh();
  };
  E.stopScan = function () { if (A && E.scanning) A.stopScan(); E.scanning = false; };

  E.connect = function (kind, id, name) {
    if (!A) return;
    E.stopScan();
    pending = { kind: kind, id: id, name: name || id };
    E.conn = { state: 'connecting', kind: kind, name: pending.name, msg: '' };
    updateChip();
    E.sheetRefresh();
    A.connect(kind, id);
  };
  E.disconnect = function () {
    if (!A) return;
    A.disconnect();
  };

  function setConn(o) {
    var c = E.conn;
    c.state = o.s;
    if (o.kind) c.kind = o.kind;
    c.msg = o.msg || '';
    if (o.s === 'connected') {
      if (pending) c.name = pending.name;
      E.rssi = null; E.lat = null; E.latHist = []; E.lastPong = 0;
      if (pending) { E.cfg.last = { kind: pending.kind, id: pending.id, name: pending.name }; E.save(); }
      E.log('sy', 'connected: ' + c.name);
      E.send('ACC,' + E.cfg.acc, 'nt');
      E.send('DEC,' + E.cfg.dec, 'nt');
      if (E.cfg.stTouched && E.sendStepperCfg) E.sendStepperCfg();
      startPing();
      E.toast('Connected to ' + c.name);
    } else if (o.s === 'error' || o.s === 'disconnected') {
      stopPing();
      E.releaseAll();
      E.rssi = null; E.lat = null;
      E.log('sy', o.s === 'error' ? 'error: ' + o.msg : 'disconnected');
      if (o.s === 'error') E.toast(o.msg || 'Connection failed', true);
      else if (c.name) E.toast('Disconnected');
    }
    updateChip();
    E.sheetRefresh();
  }

  function startPing() {
    stopPing();
    var go = function () { if (E.connected()) { E.send('PING,' + Date.now(), 'ping'); } };
    setTimeout(go, 300);
    pingT = setInterval(go, 2000);
  }
  function stopPing() { if (pingT) { clearInterval(pingT); pingT = null; } }

  function addDev(o) {
    var d = E.devs.get(o.id) || {};
    d.id = o.id; d.kind = o.kind; d.bonded = d.bonded || !!o.bonded;
    if (o.name) d.name = o.name; else if (!d.name) d.name = '';
    if (o.rssi) d.rssi = o.rssi;
    E.devs.set(o.id, d);
    E.sheetRefresh();
  }

  E.onNative = function (o) {
    switch (o.t) {
      case 'state': setConn(o); break;
      case 'dev': addDev(o); break;
      case 'scanEnd': E.scanning = false; E.sheetRefresh(); break;
      case 'err': E.scanning = false; E.toast(o.msg, true); E.log('sy', o.msg); E.sheetRefresh(); break;
      case 'lines': for (var i = 0; i < o.v.length; i++) E.onLine(o.v[i]); break;
      case 'rssi': E.rssi = o.v; break;
      default: break;
    }
  };

  // ---------------------------------------------------------------------------------------
  // data from the ESP
  // ---------------------------------------------------------------------------------------
  E.data = {};                         // 'A1' -> {v, t, hist: []}
  E.stp = { deg: null, t: 0, dir: 0, prev: null, prevT: 0 };
  E.radar = { pts: [], a: null, d: null, t: 0 };

  E.onLine = function (line) {
    var m;
    if (line.indexOf('PONG,') === 0) {
      E.log('rx', line, true);
      var sent = parseInt(line.slice(5), 10), now = Date.now(), l = now - sent;
      if (isFinite(sent) && l >= 0 && l < 20000) {
        E.lat = l; E.lastPong = now;
        E.latHist.push(l); if (E.latHist.length > 24) E.latHist.shift();
      }
      return;
    }
    E.log('rx', line);
    if ((m = /^([AD])(\d{1,2})=(-?\d+(?:\.\d+)?)$/.exec(line))) {
      var key = m[1] + parseInt(m[2], 10), v = parseFloat(m[3]);
      var e = E.data[key] || (E.data[key] = { v: 0, t: 0, hist: [] });
      e.v = v; e.t = Date.now(); e.hist.push(v); if (e.hist.length > 60) e.hist.shift();
    } else if ((m = /^STP,(-?\d+(?:\.\d+)?)$/.exec(line))) {
      var s = E.stp, deg = parseFloat(m[1]), n = Date.now();
      if (s.deg != null && n - s.t < 1500) { var dd = deg - s.deg; s.dir = Math.abs(dd) < 0.02 ? 0 : (dd > 0 ? 1 : -1); } else s.dir = 0;
      s.deg = deg; s.t = n;
    } else if ((m = /^RAD,(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(line))) {
      var r = E.radar, a = parseFloat(m[1]), d = parseFloat(m[2]), tt = Date.now();
      r.a = a; r.d = d; r.t = tt;
      r.pts.push({ a: a, d: d, t: tt });
      if (r.pts.length > 900) r.pts.splice(0, r.pts.length - 900);
    }
  };

  // ---------------------------------------------------------------------------------------
  // holds: anything that repeats a command while a finger is down
  // ---------------------------------------------------------------------------------------
  var holds = {};
  E.rateMs = function () { return Math.round(1000 / E.cfg.rate); };
  /** Calls fn now and then every rate interval until stopHold(id). */
  E.startHold = function (id, fn) {
    E.stopHold(id, true);
    fn();
    holds[id] = { fn: fn, timer: setInterval(fn, E.rateMs()) };
  };
  E.stopHold = function (id, silent) {
    var hd = holds[id];
    if (hd) { clearInterval(hd.timer); delete holds[id]; if (!silent && hd.onStop) hd.onStop(); }
  };
  E.onHoldStop = function (id, fn) { if (holds[id]) holds[id].onStop = fn; };
  E.releaseAll = function () {
    for (var id in holds) { var hd = holds[id]; clearInterval(hd.timer); if (hd.onStop) hd.onStop(); }
    holds = {};
    if (E.page && E.page.release) E.page.release();
  };
  E.paused = function (p) {
    if (p) {
      var was = Object.keys(holds).length > 0;
      E.releaseAll();
      if (E.connected()) { E.send('S,0', 'nt'); E.send('J,0,0', 'nt'); if (was || E.cfg.stTouched) E.send('ST,STOP', 'nt'); }
    }
  };

  // ---------------------------------------------------------------------------------------
  // the same speed ramp the Arduino library uses, so the pictures move like the car does
  // ---------------------------------------------------------------------------------------
  E.secsOf = function (v) { return 0.2 + (100 - v) / 100 * 3.8; };
  E.rampAbs = function (cur, target, dt) {
    var t = target, useAcc;
    if (cur !== 0 && cur * target < 0) { t = 0; useAcc = false; } else useAcc = Math.abs(t) > Math.abs(cur);
    var step = 100 * dt / E.secsOf(useAcc ? E.cfg.acc : E.cfg.dec);
    return t > cur ? Math.min(t, cur + step) : Math.max(t, cur - step);
  };
  E.fmt = function (v) {
    var a = Math.abs(v);
    return String(+v.toFixed(a < 10 ? 2 : (a < 100 ? 1 : 0)));
  };
  E.arc = function (cx, cy, r, a0, a1) {
    function pt(d) { var a = d * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
    var p0 = pt(a0), p1 = pt(a1);
    return 'M' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' A' + r + ' ' + r + ' 0 ' + ((a1 - a0) > 180 ? 1 : 0) + ' 1 ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1);
  };

  // ---------------------------------------------------------------------------------------
  // shared widgets
  // ---------------------------------------------------------------------------------------
  /** Hold-to-press helper: calls down() on press and up() once on release. */
  E.pressable = function (el, down, up) {
    var active = false;
    el.addEventListener('pointerdown', function (ev) {
      if (active) return;
      ev.preventDefault();
      active = true;
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      E.buzz();
      down(ev);
    });
    var end = function () { if (!active) return; active = false; if (up) up(); };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    el.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    el._endPress = end;
  };

  E.throttle = function (fn, ms) {
    var last = 0, timer = null, args = null;
    var f = function () {
      args = arguments;
      var now = Date.now(), wait = ms - (now - last);
      if (wait <= 0) { last = now; clearTimeout(timer); timer = null; fn.apply(null, args); }
      else if (!timer) { timer = setTimeout(function () { timer = null; last = Date.now(); fn.apply(null, args); }, wait); }
    };
    f.flush = function () { if (timer) { clearTimeout(timer); timer = null; last = Date.now(); fn.apply(null, args); } };
    return f;
  };

  /** A slider. opts: max, value, color, aria, onInput(v). Returns {el, set(v)}. */
  E.slider = function (opts) {
    var max = opts.max, val = opts.value;
    var fl = h('div', { class: 'fl', style: 'background:' + (opts.color || '#22d3ee') });
    var th = h('div', { class: 'th' });
    var el = h('div', { class: 'slider', role: 'slider', tabindex: 0, 'aria-label': opts.aria || 'slider', 'aria-valuemin': 0, 'aria-valuemax': max },
      h('div', { class: 'tr' }), fl, th);
    function paint() {
      var f = clamp(val / max, 0, 1), pos = 'calc(14px + (100% - 28px) * ' + f.toFixed(4) + ')';
      fl.style.width = 'calc((100% - 28px) * ' + f.toFixed(4) + ')';
      th.style.left = pos;
      el.setAttribute('aria-valuenow', Math.round(val));
    }
    function fromEvent(ev) {
      var r = el.getBoundingClientRect();
      return Math.round(clamp((ev.clientX - r.left - 14) / ((r.width - 28) || 1), 0, 1) * max);
    }
    var dragging = false;
    el.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); dragging = true;
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      val = fromEvent(ev); paint(); opts.onInput(val);
    });
    el.addEventListener('pointermove', function (ev) { if (dragging) { var v = fromEvent(ev); if (v !== val) { val = v; paint(); opts.onInput(val); } } });
    var end = function () { if (dragging) { dragging = false; if (opts.onEnd) opts.onEnd(val); } };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', function (ev) {
      var d = (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') ? 1 : ((ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') ? -1 : 0);
      if (d) { ev.preventDefault(); val = clamp(val + d * Math.max(1, Math.round(max / 20)), 0, max); paint(); opts.onInput(val); if (opts.onEnd) opts.onEnd(val); }
    });
    paint();
    return { el: el, set: function (v) { val = clamp(v, 0, max); paint(); }, get: function () { return val; } };
  };

  /** A row of chips. items: [[label, value]]. Returns {el, set(v)}. */
  E.chips = function (items, value, onPick, cls) {
    var el = h('div', { class: 'chips' });
    var btns = items.map(function (it) {
      var b = h('button', { type: 'button', class: 'cb ' + (cls || '') }, it[0]);
      b.addEventListener('click', function () { if (b.disabled) return; E.buzz(); onPick(it[1]); });
      el.append(b);
      return b;
    });
    function set(v) { btns.forEach(function (b, i) { b.classList.toggle('on', items[i][1] === v); b.setAttribute('aria-pressed', items[i][1] === v); }); }
    set(value);
    return { el: el, set: set, btns: btns };
  };

  E.toggle = function (title, desc, on, onChange, cls) {
    var tg = h('span', { class: 'tg ' + (cls || '') }, h('i'));
    var b = h('button', { type: 'button', class: 'tgl', role: 'switch' },
      h('span', null, h('div', { class: 'a' }, title), desc ? h('div', { class: 'b' }, desc) : null), tg);
    function set(v) { on = !!v; tg.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
    b.addEventListener('click', function () { E.buzz(); set(!on); onChange(on); });
    set(on);
    return { el: b, set: set };
  };

  E.field = function (label, value, onChange, opts) {
    opts = opts || {};
    var inp = h('input', { class: 'in', type: 'text', value: value, inputmode: opts.numeric ? 'decimal' : 'text', maxlength: opts.max || 24, autocomplete: 'off', autocapitalize: opts.upper ? 'characters' : 'sentences', 'aria-label': label });
    inp.addEventListener('input', function () { onChange(inp.value); });
    return h('div', { class: 'fr' }, h('label', null, label), inp);
  };

  // ---------------------------------------------------------------------------------------
  // layers: sheets and full-screen overlays, with a back stack
  // ---------------------------------------------------------------------------------------
  var stack = [];
  E.open = function (el, onClose) {
    var layer = E.$('#layer');
    layer.append(el);
    var item = { el: el, onClose: onClose };
    stack.push(item);
    return item;
  };
  E.closeItem = function (item) {
    var i = stack.indexOf(item);
    if (i < 0) return;
    stack.splice(i, 1);
    if (item.el.parentNode) item.el.parentNode.removeChild(item.el);
    if (item.onClose) item.onClose();
  };
  E.closeTop = function () { if (stack.length) { E.closeItem(stack[stack.length - 1]); return true; } return false; };

  E.back = function () {
    if (E.closeTop()) return;
    if (E.tab === 'settings') { E.go(E.prevTab || 'buttons'); return; }
    if (E.tab !== 'buttons') { E.go('buttons'); return; }
    if (A) A.exit();
  };

  /** A bottom sheet. Returns the item; fill body with content. */
  E.sheet = function (title, body, onClose) {
    var wrap = h('div', null);
    var item;
    var scrim = h('div', { class: 'scrim', onclick: function () { E.closeItem(item); } });
    var sh = h('div', { class: 'sheet', role: 'dialog', 'aria-label': title },
      h('div', { class: 'grab' }),
      h('div', { class: 'row' }, h('h2', { class: 'd' }, title),
        h('button', { type: 'button', class: 'btn', 'aria-label': 'Close', html: E.icon('close', 18), onclick: function () { E.closeItem(item); } })),
      body);
    sh.style.overflowY = 'auto';
    wrap.append(scrim, sh);
    item = E.open(wrap, onClose);
    return item;
  };

  /** A full-screen overlay with a title bar. */
  E.overlay = function (title, body, actions, onClose) {
    var item;
    var bar = h('div', { class: 'bar' },
      h('button', { type: 'button', class: 'ib', 'aria-label': 'Back', html: E.icon('back', 20), onclick: function () { E.closeItem(item); } }),
      h('h2', { class: 'd' }, title), actions || null);
    var el = h('div', { class: 'ov' }, bar, body);
    item = E.open(el, onClose);
    return item;
  };

  // ---------------------------------------------------------------------------------------
  // header, strip, nav
  // ---------------------------------------------------------------------------------------
  var TABS = [
    ['buttons', 'RC Car', 'buttons'], ['joystick', 'Joystick', 'joystick'], ['dash', 'Dashboard', 'dash'], ['switches', 'Switches', 'switches'],
    ['servo', 'Servo', 'servo'], ['radar', 'Radar', 'radar'], ['stepper', 'Stepper', 'stepper']
  ];
  E.tabs = TABS;

  function updateChip() {
    var c = E.conn, chip = E.$('#chip');
    var dot = c.state === 'connected' ? 'ok' : (c.state === 'connecting' ? 'busy' : (c.state === 'error' ? 'err' : ''));
    var icon = E.cfg.link === 'wifi' ? 'wifi' : 'bt';
    var name = c.state === 'connected' || c.state === 'connecting' ? (c.name || 'ESP') : (c.state === 'error' ? 'Retry' : 'Connect');
    chip.innerHTML = '<span style="color:#67e8f9;display:flex">' + E.icon(icon, 18) + '</span><span class="n">' + E.esc(name) + '</span><span class="dot ' + dot + '"></span>';
    chip.setAttribute('aria-label', 'Connection: ' + (c.state === 'connected' ? 'connected to ' + c.name : c.state));
  }
  E.updateChip = updateChip;

  function updateStrip() {
    var link = E.conn.state === 'connected' ? E.conn.kind : E.cfg.link;
    E.$('#sigK').textContent = 'SIGNAL · ' + (E.linkShort[link] || '');
    var now = Date.now();
    var hasSig = E.connected() && E.rssi != null;
    E.$('#sigV').textContent = hasSig ? E.rssi : '-';
    E.$('#sigU').textContent = hasSig ? 'dBm' : (E.connected() && link === 'classic' ? 'n/a' : 'dBm');
    var lvl = !hasSig ? 0 : (E.rssi > -60 ? 4 : E.rssi > -70 ? 3 : E.rssi > -80 ? 2 : 1);
    var bars = E.$('#sigBars').children;
    for (var i = 0; i < 4; i++) bars[i].className = i < lvl ? 'on' : '';
    var fresh = E.connected() && E.lat != null && now - E.lastPong < 6000;
    E.$('#latV').textContent = fresh ? E.lat : '-';
    var hs = E.latHist, pts = '';
    if (fresh && hs.length > 1) {
      var mx = Math.max.apply(null, hs.concat([20])), mn = Math.min.apply(null, hs);
      pts = hs.map(function (v, i) { return (i * 56 / (hs.length - 1)).toFixed(1) + ',' + (21 - (v - mn) / ((mx - mn) || 1) * 18).toFixed(1); }).join(' ');
    }
    E.$('#latLine').setAttribute('points', pts);
  }

  function buildNav() {
    var nav = E.$('#nav');
    nav.innerHTML = '';
    TABS.forEach(function (t) {
      var b = h('button', { type: 'button', 'data-tab': t[0], 'aria-label': t[1], html: E.icon(t[2], 22) + '<span>' + t[1] + '</span>',
        onclick: function () { E.buzz(); E.closeAll(); E.go(t[0]); } });
      nav.append(b);
    });
  }
  E.closeAll = function () { while (stack.length) E.closeItem(stack[stack.length - 1]); };

  E.go = function (name) {
    var main = E.$('#main');
    if (E.page && E.page.destroy) E.page.destroy();
    E.releaseAll();
    if (E.tab && E.tab !== 'settings') E.prevTab = E.tab;
    E.tab = name;
    main.innerHTML = '';
    var def = E.pages[name];
    E.page = def.mount(main) || {};
    var btns = E.$('#nav').children;
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].getAttribute('data-tab') === name);
    var g = E.$('#gear');
    g.classList.toggle('on', name === 'settings');
    g.setAttribute('aria-pressed', name === 'settings');
  };

  E.sheetRefresh = function () { if (E.sheetUpdate) E.sheetUpdate(); };

  // ---------------------------------------------------------------------------------------
  // start
  // ---------------------------------------------------------------------------------------
  window.Native = {
    event: function (s) { var o; try { o = JSON.parse(s); } catch (e) { return; } try { E.onNative(o); } catch (e2) { if (window.console) console.error(e2); } },
    back: function () { E.back(); },
    paused: function (p) { E.paused(p); }
  };

  var lastTick = Date.now();
  E.start = function () {
    A = window.Android || null;
    buildNav();
    var gear = E.$('#gear');
    gear.innerHTML = E.icon('gear', 22);
    gear.addEventListener('click', function () {
      E.buzz(); E.closeAll();
      if (E.tab === 'settings') E.go(E.prevTab || 'buttons'); else E.go('settings');
    });
    E.$('#chip').addEventListener('click', function () { E.buzz(); if (E.openConnect) E.openConnect(); });
    updateChip();
    if (A && A.keepAwake) { try { A.keepAwake(!!E.cfg.awake); } catch (e) { /* ignore */ } }
    E.go('buttons');
    setInterval(function () {
      var now = Date.now(), dt = Math.min(0.25, (now - lastTick) / 1000);
      lastTick = now;
      try { updateStrip(); if (E.page && E.page.update) E.page.update(dt); } catch (e) { if (window.console) console.error(e); }
    }, 100);
  };
})();
