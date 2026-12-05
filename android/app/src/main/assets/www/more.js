'use strict';
/* ESP Control: connection sheet, Settings, Terminal, User guide. */
(function () {
  var E = window.E, h = E.h;
  var A = function () { return window.Android || null; };

  E.copy = function (text, what) {
    var a = A();
    if (a && a.copy) { try { a.copy(text); E.toast((what || 'Text') + ' copied'); return; } catch (e) { /* fall through */ } }
    try { navigator.clipboard.writeText(text).then(function () { E.toast((what || 'Text') + ' copied'); }, function () { E.toast('Could not copy. Select the text and copy it.', true); }); }
    catch (e2) { E.toast('Could not copy. Select the text and copy it.', true); }
  };
  E.url = function (u) { var a = A(); if (a && a.openUrl) a.openUrl(u); else E.toast(u); };

  // ---------------------------------------------------------------------------------------
  // Connection sheet
  // ---------------------------------------------------------------------------------------
  var cur = null;

  E.openConnect = function () {
    if (cur) return;
    var cfg = E.cfg;
    var linkC = E.chips([['Bluetooth Classic', 'classic'], ['Bluetooth LE', 'ble'], ['Wi-Fi', 'wifi']], cfg.link, pick, '');
    var status = h('div', { class: 'info' });
    var discBtn = h('button', { type: 'button', class: 'btn', onclick: function () { E.buzz(); E.disconnect(); } }, 'Disconnect');
    var scanBtn = h('button', { type: 'button', class: 'btn pr fl', onclick: function () { E.buzz(); if (E.scanning) { E.stopScan(); refresh(); } else E.scan(); } });
    var allT = E.toggle('Show all BLE devices', 'Off: only ESPs running rafidespapp_ble.h', E.bleAll, function (v) { E.bleAll = v; E.scan(); });
    var listEl = h('div', { class: 'lst' });
    var devBox = h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, h('div', { class: 'row' }, scanBtn), allT.el, listEl);
    var wifiIn = h('input', { class: 'in', type: 'text', value: cfg.wifi, maxlength: 40, autocapitalize: 'none', autocomplete: 'off', 'aria-label': 'ESP address' });
    wifiIn.addEventListener('input', function () { cfg.wifi = wifiIn.value.trim(); E.save(); });
    var wifiBox = h('div', { style: 'display:flex;flex-direction:column;gap:10px' },
      h('div', { class: 'hint' }, 'First join the ESP\'s Wi-Fi network in Android settings (for the library default: name ESP32-CAR, password 12345678). If Android asks to keep a network without internet, keep it. Then connect:'),
      h('div', { class: 'fr' }, wifiIn, h('button', { type: 'button', class: 'btn pr', onclick: function () { E.buzz(); var v = wifiIn.value.trim() || '192.168.4.1:81'; if (v.indexOf(':') < 0) v += ':81'; cfg.wifi = v; E.save(); E.connect('wifi', v, v); item && E.closeItem(item); } }, 'Connect')),
      h('div', { class: 'hint' }, 'Address format: host:port. The port is 81 for the library.'));
    var body = h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
      h('div', null, h('div', { class: 'lbl', style: 'margin-bottom:6px' }, 'Link'), linkC.el), status, devBox, wifiBox);
    var item;

    function pick(kind) {
      if (kind === 'classic' && !E.board().classic) { E.toast(E.board().title + ' has no Bluetooth Classic. Use BLE or Wi-Fi.', true); return; }
      E.stopScan(); E.devs.clear();
      cfg.link = kind; E.save(); E.updateChip(); refresh();
      if (kind !== 'wifi' && !E.connected()) E.scan();
    }

    function refresh() {
      linkC.set(cfg.link);
      linkC.btns[0].disabled = !E.board().classic;
      var c = E.conn, l = cfg.link;
      var txt = c.state === 'connected' ? 'Connected to ' + c.name + ' (' + (E.linkLabel[c.kind] || '') + ')'
        : c.state === 'connecting' ? 'Connecting to ' + c.name + '...'
          : c.state === 'error' ? 'Could not connect: ' + (c.msg || 'unknown error')
            : 'Not connected';
      status.textContent = txt;
      status.className = c.state === 'error' ? 'warn' : 'info';
      status.style.display = '';
      if (c.state === 'connected') { status.append(' '); status.append(discBtn); discBtn.style.marginTop = '8px'; discBtn.style.display = 'inline-flex'; }
      devBox.style.display = l === 'wifi' ? 'none' : 'flex';
      wifiBox.style.display = l === 'wifi' ? 'flex' : 'none';
      allT.el.style.display = l === 'ble' ? '' : 'none';
      scanBtn.innerHTML = E.icon('scan', 18) + (E.scanning ? 'Scanning... (tap to stop)' : 'Scan for devices');
      listEl.innerHTML = '';
      if (l === 'wifi') return;
      var arr = Array.from(E.devs.values()).filter(function (d) { return d.kind === l; });
      arr.sort(function (a, b) { return (b.bonded ? 1 : 0) - (a.bonded ? 1 : 0) || (b.rssi || -999) - (a.rssi || -999); });
      if (cfg.last && cfg.last.kind === l && !arr.some(function (d) { return d.id === cfg.last.id; })) {
        arr.push({ id: cfg.last.id, name: cfg.last.name, kind: l, last: true });
      }
      arr.forEach(function (d) {
        var isCur = c.state === 'connected' && cfg.last && cfg.last.id === d.id;
        listEl.append(h('button', { type: 'button', class: 'li', onclick: function () { E.buzz(); E.connect(l, d.id, d.name || d.id); E.closeItem(item); } },
          h('span', null, h('div', { class: 'a' }, d.name || '(no name)'), h('div', { class: 'b m' }, d.id + (d.last ? '  · last used' : ''))),
          h('span', { class: 'm', style: 'font-size:12px;color:#9aa8d0;text-align:right' }, isCur ? 'connected' : (d.bonded ? 'paired' : (d.rssi ? d.rssi + ' dBm' : '')))));
      });
      if (!arr.length) {
        listEl.append(h('div', { class: 'empty' }, E.scanning ? 'Looking for devices...' :
          (l === 'classic' ? 'No device yet. Pair the ESP in Android Bluetooth settings first, then scan again. The ESP sketch must use Bluetooth Classic (rafidespapp_bluetooth.h, or rafidespapp_auto.h on the DevKit).'
            : 'No ESP found. Check that the sketch uses rafidespapp_ble.h and is running, or switch on "Show all BLE devices".')));
      }
    }

    E.sheetUpdate = refresh;
    item = E.sheet('Connect to ESP', body, function () { cur = null; E.sheetUpdate = null; E.stopScan(); });
    cur = item;
    refresh();
    if (cfg.link !== 'wifi' && !E.connected() && E.conn.state !== 'connecting') E.scan();
  };

  // ---------------------------------------------------------------------------------------
  // Terminal
  // ---------------------------------------------------------------------------------------
  E.openTerminal = function () {
    var term = h('div', { class: 'term sc', role: 'log', 'aria-label': 'Terminal' });
    var inp = h('input', { class: 'in', type: 'text', maxlength: 60, placeholder: 'Type a line, for example F,60', autocapitalize: 'none', autocomplete: 'off', 'aria-label': 'Line to send' });
    var stick = true, queued = false;
    function render() {
      queued = false;
      term.innerHTML = '';
      if (!E.logs.length) { term.append(h('div', { class: 'sy' }, 'Nothing yet. Lines sent and received show here.')); return; }
      E.logs.forEach(function (l) {
        var t = new Date(l.t), ts = ('0' + t.getMinutes()).slice(-2) + ':' + ('0' + t.getSeconds()).slice(-2) + '.' + ('00' + t.getMilliseconds()).slice(-3);
        term.append(h('div', { class: l.dir }, (l.dir === 'tx' ? 'TX › ' : l.dir === 'rx' ? 'RX ‹ ' : '-- ') + l.text, l.n > 1 ? h('em', null, '×' + l.n) : null, h('em', null, ts)));
      });
      if (stick) term.scrollTop = term.scrollHeight;
    }
    E.logHook = function () { if (!queued) { queued = true; requestAnimationFrame(render); } };
    term.addEventListener('scroll', function () { stick = term.scrollTop + term.clientHeight >= term.scrollHeight - 24; });
    function send() {
      var v = inp.value.trim(); if (!v) return;
      if (v.length >= 64) { E.toast('The library drops lines of 64 characters or more.', true); return; }
      E.send(v); inp.value = '';
    }
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') send(); });
    var pingT = E.toggle('Show PING / PONG', 'The app checks latency every 2 seconds', E.showPing, function (v) { E.showPing = v; });
    var actions = h('div', { style: 'display:flex;gap:8px' },
      h('button', { type: 'button', class: 'ib', 'aria-label': 'Copy all', html: E.icon('copy', 18), onclick: function () { E.copy(E.logs.map(function (l) { return (l.dir === 'tx' ? 'TX ' : l.dir === 'rx' ? 'RX ' : '-- ') + l.text; }).join('\n'), 'Terminal'); } }),
      h('button', { type: 'button', class: 'ib', 'aria-label': 'Clear', html: E.icon('trash', 18), onclick: function () { E.logs.length = 0; render(); } }));
    var body = h('div', { class: 'body' }, term, pingT.el,
      h('div', { class: 'fr' }, inp, h('button', { type: 'button', class: 'btn pr', 'aria-label': 'Send', html: E.icon('send', 18), onclick: send })));
    var item = E.overlay('Terminal', body, actions, function () { E.logHook = null; });
    render();
  };

  // ---------------------------------------------------------------------------------------
  // User guide
  // ---------------------------------------------------------------------------------------
  function block(b) {
    switch (b.k) {
      case 'h': return h('h3', { class: 'd' }, b.t);
      case 'p': return h('p', null, b.t);
      case 'note': return h('div', { class: 'note' }, b.t);
      case 'list': return h(b.ordered ? 'ol' : 'ul', null, b.items.map(function (t) { return h('li', null, t); }));
      case 'code': return h('div', { class: 'code' }, h('pre', null, b.t), h('button', { type: 'button', onclick: function () { E.copy(b.t, 'Code'); } }, 'Copy'));
      case 'kv': return h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, b.rows.map(function (r) { return h('div', { class: 'kvr' }, h('b', null, r[0]), h('span', null, r[1])); }));
      case 'qa': return h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, b.rows.map(function (r) { return h('div', { class: 'kvr' }, h('b', { style: 'color:#fde68a' }, r[0]), h('span', null, r[1])); }));
      default: return h('div');
    }
  }

  E.openGuide = function (startId) {
    var topics = window.GUIDE || [];
    function topic(t) {
      var body = h('div', { class: 'body sc' }, h('div', { class: 'gt' }, h('div', { class: 'hint' }, t.sub), t.blocks.map(block)));
      E.overlay(t.title, body);
    }
    var list = h('div', { class: 'body sc' }, h('div', { class: 'lst' }, topics.map(function (t, i) {
      return h('button', { type: 'button', class: 'li', onclick: function () { E.buzz(); topic(t); } },
        h('span', null, h('div', { class: 'a' }, (i + 1) + '. ' + t.title), h('div', { class: 'b' }, t.sub)), h('span', { html: E.icon('chev', 18), style: 'color:#9aa8d0' }));
    })));
    E.overlay('User guide', list);
    if (startId) { topics.forEach(function (t) { if (t.id === startId) topic(t); }); }
  };

  // ---------------------------------------------------------------------------------------
  // Settings page
  // ---------------------------------------------------------------------------------------
  var GROUPS = [['drive', 'Motors (L298N or TB6612 driver)'], ['stepper', 'Stepper driver (A4988, DRV8825, TB6600)'], ['servo', 'Servos'], ['radar', 'Ultrasonic sensor'], ['io', 'Switches and inputs']];

  function pinText(v) { return v < 0 ? 'none' : 'GPIO ' + v; }

  function sketchHead() {
    var b = E.board(), def = b.classic ? 'classic' : 'ble', l = E.cfg.link;
    var s = '';
    if (l !== def) s += l === 'wifi' ? '#define RAFIDESPAPP_LINK_WIFI\n' : '#define RAFIDESPAPP_LINK_BLE\n';
    s += '#include <rafidespapp.h>\n#include <rafidespapp_auto.h>\n\nRafidEspAuto phoneLink("ESP32-CAR");\nRafidEspApp app;';
    return s;
  }

  E.pages.settings = {
    mount: function (root) {
      var cfg = E.cfg;
      var page = h('div', { class: 'page set sc', style: 'overflow-y:auto' });
      var boardBox = h('div', { class: 'card sec' });

      // profile
      var profile = h('div', { class: 'card sec' },
        h('div', { class: 'row' },
          h('div', { style: 'display:flex;align-items:center;gap:12px' },
            h('div', { class: 'logo d', style: 'width:48px;height:48px;border-radius:16px;font-size:22px;font-weight:700;color:#fff' }, 'R'),
            h('div', null, h('div', { class: 'd', style: 'font-size:18px;font-weight:700' }, 'Rafid'), h('div', { class: 'hint m' }, '01717619164')))),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn wa fl', html: E.icon('chat', 18) + 'WhatsApp', onclick: function () { E.buzz(); E.url('https://wa.me/8801717619164'); } }),
          h('button', { type: 'button', class: 'btn fl', html: E.icon('phone', 18) + 'Call', onclick: function () { E.buzz(); E.url('tel:01717619164'); } })),
        h('div', { class: 'hint' }, 'Questions, a bug, or a feature you want? Send a message with your board and what you see.'));

      // board and link
      function buildBoard() {
        var b = E.board(), bd = window.BOARDS;
        boardBox.innerHTML = '';
        var bc = E.chips(Object.keys(bd.boards).map(function (k) { return [bd.boards[k].title.replace(' DevKit (30-pin)', ' DevKit 30-pin'), k]; }), cfg.board, function (k) {
          cfg.board = k; E.fixLink(); E.save(); E.updateChip(); buildBoard();
        }, '');
        var lc = E.chips([['Classic', 'classic'], ['BLE', 'ble'], ['Wi-Fi', 'wifi']], cfg.link, function (k) {
          if (k === 'classic' && !b.classic) { E.toast(b.title + ' has no Bluetooth Classic.', true); return; }
          cfg.link = k; E.save(); E.updateChip(); buildBoard();
        }, 'vi');
        lc.btns[0].disabled = !b.classic;
        function yn(ok) { return h('span', { style: 'font-family:inherit;font-weight:700;color:' + (ok ? '#a3e635' : '#ff8a9d') }, ok ? 'yes' : 'no'); }
        function hd(t) { return h('span', { style: 'font-family:inherit;color:#9aa8d0;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase' }, t); }
        var sup = h('div', { class: 'pins', style: 'grid-template-columns:1fr auto auto auto;gap:4px 14px;align-items:center' },
          h('span', null, ''), hd('Classic'), hd('BLE'), hd('Wi-Fi'),
          h('span', null, b.title), yn(b.classic), yn(true), yn(true));
        var head = sketchHead();
        var pinsEl = h('div', { class: 'pins pinlist' });
        GROUPS.forEach(function (g) {
          var roles = bd.roles.filter(function (r) { return r.group === g[0]; });
          if (!roles.length) return;
          pinsEl.append(h('span', { class: 'g' }, g[1]));
          roles.forEach(function (r) { pinsEl.append(h('span', null, r.label), h('span', null, pinText(b.pins[r.key]))); });
        });
        var cpp = bd.roles.filter(function (r) { return b.pins[r.key] >= 0; }).map(function (r) { return 'const int ' + r.key + ' = ' + b.pins[r.key] + ';'; }).join('\n');
        boardBox.append(
          h('h2', { class: 'd' }, 'Board and link'),
          h('div', { class: 'hint' }, 'Pick the board you flash. Links your board cannot do are switched off.'),
          bc.el, h('div', { class: 'lbl' }, 'Link to use'), lc.el, sup,
          b.notes ? h('div', { class: 'info' }, b.notes) : null,
          h('div', { class: 'lbl', style: 'margin-top:4px' }, 'Sketch header for this choice'),
          h('div', { class: 'code' }, h('pre', null, head), h('button', { type: 'button', onclick: function () { E.copy(head, 'Code'); } }, 'Copy')),
          h('div', { class: 'lbl', style: 'margin-top:4px' }, 'Suggested pins for ' + b.title),
          pinsEl,
          h('button', { type: 'button', class: 'btn', html: E.icon('copy', 18) + 'Copy pins as C++', onclick: function () { E.copy(cpp, 'Pins'); } }),
          h('div', { class: 'warn' }, h('b', null, 'Avoid these pins'), h('ul', { style: 'margin:6px 0 0;padding-left:18px' }, b.avoid.map(function (a) { return h('li', null, a); }))),
          h('div', { class: 'hint' }, 'The same table is in the library as rafidespapp_pins.h, and the examples use it. Groups share pin numbers, so use one feature at a time unless an example says otherwise. Check your own module\'s datasheet.'));
      }

      // app settings
      var rate = E.chips([5, 10, 20].map(function (n) { return [n + ' Hz', n]; }), cfg.rate, function (n) { cfg.rate = n; rate.set(n); E.save(); }, 'vi');
      var vib = E.toggle('Vibrate on press', 'A short buzz when a control is pressed', cfg.vib, function (v) { cfg.vib = v; E.save(); });
      var awake = E.toggle('Keep screen on', 'Stop the phone sleeping while you drive', cfg.awake, function (v) { cfg.awake = v; E.save(); var a = A(); if (a && a.keepAwake) a.keepAwake(v); });
      var resetArm = false;
      var resetBtn = h('button', { type: 'button', class: 'btn', onclick: function () {
        if (!resetArm) { resetArm = true; resetBtn.textContent = 'Tap again to reset everything'; setTimeout(function () { resetArm = false; resetBtn.textContent = 'Reset app settings'; }, 3500); return; }
        E.resetCfg(); E.toast('Settings reset'); E.go('settings'); E.updateChip();
      } }, 'Reset app settings');
      var app = h('div', { class: 'card sec' }, h('h2', { class: 'd' }, 'App'),
        h('div', null, h('div', { class: 'lbl', style: 'margin-bottom:6px' }, 'Send rate while a control is held'), rate.el,
          h('div', { class: 'hint', style: 'margin-top:6px' }, 'The ESP library stops the car if nothing arrives for 600 ms, so keep this at 5 Hz or more.')),
        vib.el, awake.el, resetBtn);

      // tools
      var tools = h('div', { class: 'card sec' }, h('h2', { class: 'd' }, 'Help and tools'),
        h('div', { class: 'lst' },
          h('button', { type: 'button', class: 'li', onclick: function () { E.buzz(); E.openGuide(); } },
            h('span', null, h('div', { class: 'a' }, 'User guide and documentation'), h('div', { class: 'b' }, 'Quick start, commands, library, wiring, troubleshooting')), h('span', { html: E.icon('book', 20), style: 'color:#a78bfa' })),
          h('button', { type: 'button', class: 'li', onclick: function () { E.buzz(); E.openTerminal(); } },
            h('span', null, h('div', { class: 'a' }, 'Terminal'), h('div', { class: 'b' }, 'See every line sent and received, and send your own')), h('span', { html: E.icon('term', 20), style: 'color:#22d3ee' })),
          h('button', { type: 'button', class: 'li', onclick: function () { E.buzz(); E.openGuide('commands'); } },
            h('span', null, h('div', { class: 'a' }, 'Command reference'), h('div', { class: 'b' }, 'Every line the app sends and understands')), h('span', { html: E.icon('chev', 18), style: 'color:#9aa8d0' }))));

      var about = h('div', { class: 'card sec' }, h('h2', { class: 'd' }, 'About'),
        h('div', { class: 'pins' }, h('span', null, 'App'), h('span', null, 'ESP Control 1.0.0'), h('span', null, 'Arduino library'), h('span', null, 'RafidEspApp 1.0.0'),
          h('span', null, 'Include'), h('span', null, '#include <rafidespapp.h>'), h('span', null, 'Boards'), h('span', null, 'ESP32 / S3 / C3')),
        h('div', { class: 'hint' }, 'Made by Rafid. The app and the library speak one short text line per action, so you can also write your own receiver for any board.'));

      page.append(profile, boardBox, app, tools, about);
      root.append(page);
      buildBoard();
      return {};
    }
  };
})();
