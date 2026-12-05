package com.rafid.espcontrol;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.ParcelUuid;
import android.util.Log;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Everything the web page can ask the phone to do. The page calls these methods as Android.xxx(),
 * and the phone answers by calling window.Native.event(json) in the page.
 */
final class EspBridge {
    private static final String TAG = "EspControl";
    static final int REQ_PERMISSIONS = 42;

    private final MainActivity act;
    private final WebView web;
    private final SharedPreferences prefs;
    private final Handler main = new Handler(Looper.getMainLooper());

    private Link link;
    private int generation = 0;
    private String lastState = "idle";

    private Runnable afterPermission;
    private BluetoothLeScanner bleScanner;
    private ScanCallback bleCallback;
    private BroadcastReceiver classicReceiver;
    private Runnable scanTimeout;

    private final List<String> lineBatch = new ArrayList<String>();
    private boolean flushPosted = false;

    EspBridge(MainActivity act, WebView web) {
        this.act = act;
        this.web = web;
        this.prefs = act.getSharedPreferences("espcontrol", Context.MODE_PRIVATE);
    }

    // ---------------------------------------------------------------------------------------
    // calls from the page
    // ---------------------------------------------------------------------------------------

    @JavascriptInterface
    public String info() {
        JSONObject o = new JSONObject();
        try {
            BluetoothAdapter a = adapter();
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("model", Build.MODEL);
            o.put("ble", act.getPackageManager().hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE));
            o.put("bt", a != null);
            o.put("btOn", a != null && a.isEnabled());
        } catch (JSONException e) {
            Log.w(TAG, e);
        } catch (SecurityException e) {
            Log.w(TAG, e);
        }
        return o.toString();
    }

    /** mode: "ble" (ESP Control devices), "ble-all" (every BLE device) or "classic". */
    @JavascriptInterface
    public void scan(final String mode) {
        guarded(new Runnable() {
            @Override
            public void run() {
                stopScanNow();
                final BluetoothAdapter a = adapter();
                if (a == null) {
                    emitError("This phone has no Bluetooth");
                    return;
                }
                if (!a.isEnabled()) {
                    emitError("Turn Bluetooth on, then scan again");
                    return;
                }
                withPermission(true, new Runnable() {
                    @Override
                    public void run() {
                        if ("classic".equals(mode)) startClassicScan(a);
                        else startBleScan(a, "ble".equals(mode));
                    }
                });
            }
        });
    }

    @JavascriptInterface
    public void stopScan() {
        guarded(new Runnable() {
            @Override
            public void run() {
                stopScanNow();
            }
        });
    }

    /** kind: "ble", "classic" or "wifi". target: a Bluetooth address, or host:port for Wi-Fi. */
    @JavascriptInterface
    public void connect(final String kind, final String target) {
        guarded(new Runnable() {
            @Override
            public void run() {
                stopScanNow();
                dropLink();
                final int gen = ++generation;
                final Link.Listener listener = listenerFor(gen, kind);
                if ("wifi".equals(kind)) {
                    link = new WifiLink(act, listener);
                    link.connect(target);
                    return;
                }
                BluetoothAdapter a = adapter();
                if (a == null) {
                    emitError("This phone has no Bluetooth");
                    return;
                }
                if (!a.isEnabled()) {
                    emitError("Turn Bluetooth on, then connect again");
                    return;
                }
                final Link made = "classic".equals(kind) ? new ClassicLink(a, listener) : new BleLink(act, listener);
                link = made;
                withPermission(false, new Runnable() {
                    @Override
                    public void run() {
                        made.connect(target);
                    }
                });
            }
        });
    }

    /** Sends one command line. */
    @JavascriptInterface
    public void send(String line) {
        Link l = link;
        if (l != null && line != null) {
            try {
                l.write(line);
            } catch (RuntimeException e) {
                Log.w(TAG, e);
            }
        }
    }

    @JavascriptInterface
    public void disconnect() {
        guarded(new Runnable() {
            @Override
            public void run() {
                stopScanNow();
                dropLink();
                lastState = "disconnected";
                JSONObject o = new JSONObject();
                put(o, "t", "state");
                put(o, "s", "disconnected");
                put(o, "msg", "");
                emit(o);
            }
        });
    }

    @JavascriptInterface
    public String getPref(String key) {
        return prefs.getString(key, "");
    }

    @JavascriptInterface
    public void setPref(String key, String value) {
        prefs.edit().putString(key, value).apply();
    }

    @JavascriptInterface
    public void copy(final String text) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    ClipboardManager cm = (ClipboardManager) act.getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("ESP Control", text));
                } catch (RuntimeException e) {
                    Log.w(TAG, e);
                }
            }
        });
    }

    @JavascriptInterface
    public void openUrl(final String url) {
        if (url == null || !(url.startsWith("https://") || url.startsWith("tel:"))) return;
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    act.startActivity(i);
                } catch (RuntimeException e) {
                    emitError("Could not open " + url);
                }
            }
        });
    }

    /** A short buzz when a control is pressed. */
    @JavascriptInterface
    public void vibrate(final int ms) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    Vibrator v = (Vibrator) act.getSystemService(Context.VIBRATOR_SERVICE);
                    if (v == null || !v.hasVibrator()) return;
                    int d = Math.max(1, Math.min(ms, 200));
                    if (Build.VERSION.SDK_INT >= 26) {
                        v.vibrate(VibrationEffect.createOneShot(d, VibrationEffect.DEFAULT_AMPLITUDE));
                    } else {
                        v.vibrate(d);
                    }
                } catch (RuntimeException e) {
                    Log.w(TAG, e);
                }
            }
        });
    }

    /** Keep the screen on while driving (or let it sleep). */
    @JavascriptInterface
    public void keepAwake(final boolean on) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (on) act.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else act.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }

    @JavascriptInterface
    public void exit() {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                act.finish();
            }
        });
    }

    // ---------------------------------------------------------------------------------------
    // lifecycle, called by the activity
    // ---------------------------------------------------------------------------------------

    void onPermissionResult(int requestCode, String[] permissions, int[] results) {
        if (requestCode != REQ_PERMISSIONS) return;
        boolean all = results.length > 0;
        for (int r : results) {
            if (r != PackageManager.PERMISSION_GRANTED) all = false;
        }
        Runnable next = afterPermission;
        afterPermission = null;
        if (all && next != null) {
            next.run();
        } else {
            emitError("Bluetooth permission is needed. Allow it in Android settings > Apps > ESP Control > Permissions.");
        }
    }

    void shutdown() {
        try {
            stopScanNow();
            dropLink();
        } catch (RuntimeException e) {
            Log.w(TAG, e);
        }
    }

    // ---------------------------------------------------------------------------------------
    // permissions
    // ---------------------------------------------------------------------------------------

    /** Runs the action once Bluetooth permissions are granted. scanning=true also needs the scan permission. */
    private void withPermission(boolean scanning, Runnable action) {
        List<String> need = new ArrayList<String>();
        if (Build.VERSION.SDK_INT >= 31) {
            if (scanning) addIfMissing(need, Manifest.permission.BLUETOOTH_SCAN);
            addIfMissing(need, Manifest.permission.BLUETOOTH_CONNECT);
        } else if (scanning) {
            addIfMissing(need, Manifest.permission.ACCESS_FINE_LOCATION);   // Android 11 and older tie scanning to location
        }
        if (need.isEmpty()) {
            action.run();
            return;
        }
        afterPermission = action;
        act.requestPermissions(need.toArray(new String[0]), REQ_PERMISSIONS);
    }

    private void addIfMissing(List<String> list, String permission) {
        if (act.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) list.add(permission);
    }

    // ---------------------------------------------------------------------------------------
    // scanning
    // ---------------------------------------------------------------------------------------

    private void startBleScan(BluetoothAdapter a, boolean onlyEspControl) {
        BluetoothLeScanner scanner = a.getBluetoothLeScanner();
        if (scanner == null) {
            emitError("Bluetooth LE is not available");
            return;
        }
        List<ScanFilter> filters = null;
        if (onlyEspControl) {
            filters = new ArrayList<ScanFilter>();
            filters.add(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(BleLink.NUS)).build());
        }
        ScanSettings settings = new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build();
        bleCallback = new ScanCallback() {
            @Override
            public void onScanResult(int callbackType, ScanResult r) {
                String name = null;
                ScanRecord rec = r.getScanRecord();
                if (rec != null) name = rec.getDeviceName();
                if (name == null) name = safeName(r.getDevice());
                emitDevice("ble", r.getDevice().getAddress(), name, r.getRssi(), false);
            }

            @Override
            public void onScanFailed(int errorCode) {
                emitError("BLE scan failed (code " + errorCode + ")");
            }
        };
        try {
            scanner.startScan(filters, settings, bleCallback);
            bleScanner = scanner;
        } catch (SecurityException e) {
            emitError("Bluetooth permission was refused");
            return;
        }
        scheduleScanEnd(10000);
    }

    private void startClassicScan(BluetoothAdapter a) {
        IntentFilter f = new IntentFilter();
        f.addAction(BluetoothDevice.ACTION_FOUND);
        f.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
        classicReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                String action = i.getAction();
                if (BluetoothDevice.ACTION_FOUND.equals(action)) {
                    BluetoothDevice d = (BluetoothDevice) i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                    short rssi = i.getShortExtra(BluetoothDevice.EXTRA_RSSI, Short.MIN_VALUE);
                    if (d != null) emitDevice("classic", d.getAddress(), safeName(d), rssi == Short.MIN_VALUE ? 0 : rssi, false);
                } else if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(action)) {
                    emitScanEnd();
                }
            }
        };
        act.registerReceiver(classicReceiver, f);
        try {
            Set<BluetoothDevice> bonded = a.getBondedDevices();
            if (bonded != null) {
                for (BluetoothDevice d : bonded) emitDevice("classic", d.getAddress(), safeName(d), 0, true);
            }
            a.startDiscovery();
        } catch (SecurityException e) {
            emitError("Bluetooth permission was refused");
            return;
        }
        scheduleScanEnd(14000);
    }

    private void scheduleScanEnd(long ms) {
        scanTimeout = new Runnable() {
            @Override
            public void run() {
                stopScanNow();
            }
        };
        main.postDelayed(scanTimeout, ms);
    }

    private void stopScanNow() {
        boolean wasScanning = bleCallback != null || classicReceiver != null;
        if (scanTimeout != null) {
            main.removeCallbacks(scanTimeout);
            scanTimeout = null;
        }
        try {
            if (bleScanner != null && bleCallback != null) bleScanner.stopScan(bleCallback);
        } catch (RuntimeException e) {
            Log.w(TAG, e);
        }
        bleScanner = null;
        bleCallback = null;
        if (classicReceiver != null) {
            try {
                BluetoothAdapter a = adapter();
                if (a != null) a.cancelDiscovery();
                act.unregisterReceiver(classicReceiver);
            } catch (RuntimeException e) {
                Log.w(TAG, e);
            }
            classicReceiver = null;
        }
        if (wasScanning) emitScanEnd();
    }

    // ---------------------------------------------------------------------------------------
    // the link
    // ---------------------------------------------------------------------------------------

    private Link.Listener listenerFor(final int gen, final String kind) {
        return new Link.Listener() {
            @Override
            public void onState(String state, String message) {
                if (gen != generation) return;                       // an old link: ignore
                if ("disconnected".equals(state) && "error".equals(lastState)) return;   // keep the error message
                lastState = state;
                JSONObject o = new JSONObject();
                put(o, "t", "state");
                put(o, "s", state);
                put(o, "kind", kind);
                put(o, "msg", message == null ? "" : message);
                emit(o);
            }

            @Override
            public void onLine(String line) {
                if (gen != generation) return;
                synchronized (lineBatch) {
                    if (lineBatch.size() < 400) lineBatch.add(line);
                    if (!flushPosted) {
                        flushPosted = true;
                        main.postDelayed(flushLines, 30);
                    }
                }
            }

            @Override
            public void onRssi(int dbm) {
                if (gen != generation) return;
                JSONObject o = new JSONObject();
                put(o, "t", "rssi");
                put(o, "v", dbm);
                emit(o);
            }
        };
    }

    private final Runnable flushLines = new Runnable() {
        @Override
        public void run() {
            JSONArray arr = new JSONArray();
            synchronized (lineBatch) {
                for (String s : lineBatch) arr.put(s);
                lineBatch.clear();
                flushPosted = false;
            }
            if (arr.length() == 0) return;
            JSONObject o = new JSONObject();
            put(o, "t", "lines");
            put(o, "v", arr);
            emit(o);
        }
    };

    private void dropLink() {
        generation++;                     // anything the old link says from now on is ignored
        Link l = link;
        link = null;
        if (l != null) {
            try {
                l.close();
            } catch (RuntimeException e) {
                Log.w(TAG, e);
            }
        }
    }

    // ---------------------------------------------------------------------------------------
    // helpers
    // ---------------------------------------------------------------------------------------

    private BluetoothAdapter adapter() {
        BluetoothManager bm = (BluetoothManager) act.getSystemService(Context.BLUETOOTH_SERVICE);
        return bm == null ? null : bm.getAdapter();
    }

    private String safeName(BluetoothDevice d) {
        try {
            String n = d.getName();
            return n == null ? "" : n;
        } catch (SecurityException e) {
            return "";
        }
    }

    private void emitDevice(String kind, String address, String name, int rssi, boolean bonded) {
        JSONObject o = new JSONObject();
        put(o, "t", "dev");
        put(o, "kind", kind);
        put(o, "id", address);
        put(o, "name", name == null ? "" : name);
        put(o, "rssi", rssi);
        put(o, "bonded", bonded);
        emit(o);
    }

    private void emitScanEnd() {
        JSONObject o = new JSONObject();
        put(o, "t", "scanEnd");
        emit(o);
    }

    private void emitError(String message) {
        JSONObject o = new JSONObject();
        put(o, "t", "err");
        put(o, "msg", message);
        emit(o);
    }

    private static void put(JSONObject o, String key, Object value) {
        try {
            o.put(key, value);
        } catch (JSONException e) {
            Log.w(TAG, e);
        }
    }

    /** Calls window.Native.event(json) in the page. Safe from any thread. */
    private void emit(final JSONObject o) {
        final String script = "window.Native&&window.Native.event(" + JSONObject.quote(o.toString()) + ")";
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                web.evaluateJavascript(script, null);
            }
        });
    }

    /** Runs work on the main thread and keeps any mistake from crashing the app. */
    private void guarded(final Runnable work) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    work.run();
                } catch (RuntimeException e) {
                    Log.e(TAG, "bridge call failed", e);
                    emitError("Something went wrong: " + e.getClass().getSimpleName());
                }
            }
        });
    }
}
