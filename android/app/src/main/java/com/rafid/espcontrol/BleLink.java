package com.rafid.espcontrol;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import java.nio.charset.Charset;
import java.util.ArrayDeque;
import java.util.UUID;

/** Bluetooth LE link using the Nordic UART service that rafidespapp_ble.h offers. */
final class BleLink implements Link {
    static final UUID NUS = UUID.fromString("6E400001-B5A3-F393-E0A9-E50E24DCCA9E");
    static final UUID RX = UUID.fromString("6E400002-B5A3-F393-E0A9-E50E24DCCA9E");   // the phone writes here
    static final UUID TX = UUID.fromString("6E400003-B5A3-F393-E0A9-E50E24DCCA9E");   // the ESP notifies here
    private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805F9B34FB");
    private static final Charset UTF8 = Charset.forName("UTF-8");

    private final Context ctx;
    private final Listener listener;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<byte[]> queue = new ArrayDeque<byte[]>();
    private final LineSplitter splitter = new LineSplitter();
    private BluetoothGatt gatt;
    private BluetoothGattCharacteristic rx;
    private int payload = 20;
    private boolean writing = false;
    private long writeStarted = 0;
    private volatile boolean ready = false;
    private volatile boolean closed = false;

    BleLink(Context ctx, Listener listener) {
        this.ctx = ctx;
        this.listener = listener;
    }

    @Override
    public void connect(final String address) {
        listener.onState("connecting", address);
        main.post(new Runnable() {
            @Override
            public void run() {
                try {
                    BluetoothManager bm = (BluetoothManager) ctx.getSystemService(Context.BLUETOOTH_SERVICE);
                    BluetoothAdapter adapter = bm == null ? null : bm.getAdapter();
                    if (adapter == null) {
                        listener.onState("error", "This phone has no Bluetooth");
                        return;
                    }
                    BluetoothDevice device = adapter.getRemoteDevice(address);
                    gatt = device.connectGatt(ctx, false, callback, BluetoothDevice.TRANSPORT_LE);
                } catch (SecurityException e) {
                    listener.onState("error", "Bluetooth permission was refused");
                } catch (IllegalArgumentException e) {
                    listener.onState("error", "Not a Bluetooth address: " + address);
                }
            }
        });
    }

    private final BluetoothGattCallback callback = new BluetoothGattCallback() {
        @Override
        public void onConnectionStateChange(BluetoothGatt g, int status, int newState) {
            if (newState == BluetoothProfile.STATE_CONNECTED) {
                boolean asked = false;
                try {
                    asked = g.requestMtu(185);
                } catch (SecurityException e) {
                    asked = false;
                }
                if (!asked) g.discoverServices();
            } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                boolean wasReady = ready;
                cleanup();
                if (closed) {
                    listener.onState("disconnected", "");
                } else if (wasReady) {
                    listener.onState("error", "BLE connection lost");
                } else {
                    listener.onState("error", "Could not connect (status " + status + "). Is the ESP running a BLE sketch?");
                }
            }
        }

        @Override
        public void onMtuChanged(BluetoothGatt g, int mtu, int status) {
            if (status == BluetoothGatt.GATT_SUCCESS) payload = Math.max(20, mtu - 3);
            g.discoverServices();
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt g, int status) {
            BluetoothGattService svc = status == BluetoothGatt.GATT_SUCCESS ? g.getService(NUS) : null;
            if (svc == null) {
                listener.onState("error", "This device does not have the ESP Control BLE service. Use rafidespapp_ble.h on the ESP.");
                close();
                return;
            }
            rx = svc.getCharacteristic(RX);
            BluetoothGattCharacteristic tx = svc.getCharacteristic(TX);
            if (rx == null || tx == null) {
                listener.onState("error", "BLE service found, but the RX/TX characteristics are missing");
                close();
                return;
            }
            g.setCharacteristicNotification(tx, true);
            BluetoothGattDescriptor cccd = tx.getDescriptor(CCCD);
            if (cccd == null) {
                onReady();
                return;
            }
            cccd.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
            if (!g.writeDescriptor(cccd)) onReady();
        }

        @Override
        public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int status) {
            if (!ready) onReady();
        }

        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            byte[] v = c.getValue();
            if (v == null) return;
            splitter.feed(v, v.length, new LineSplitter.Sink() {
                @Override
                public void line(String text) {
                    listener.onLine(text);
                }
            });
        }

        @Override
        public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
            synchronized (queue) {
                writing = false;
            }
            pump();
        }

        @Override
        public void onReadRemoteRssi(BluetoothGatt g, int rssi, int status) {
            if (status == BluetoothGatt.GATT_SUCCESS) listener.onRssi(rssi);
        }
    };

    private void onReady() {
        ready = true;
        listener.onState("connected", "");
        pollRssi();
    }

    private void pollRssi() {
        if (closed || !ready) return;
        BluetoothGatt g = gatt;
        if (g != null) {
            try {
                g.readRemoteRssi();
            } catch (SecurityException ignored) {
                // permission was taken away
            }
        }
        main.postDelayed(new Runnable() {
            @Override
            public void run() {
                pollRssi();
            }
        }, 2000);
    }

    @Override
    public void write(String line) {
        if (!ready) return;
        byte[] all = (line + "\n").getBytes(UTF8);
        synchronized (queue) {
            if (queue.size() > 40) {
                while (queue.size() > 10) queue.pollFirst();      // the radio is behind: drop the oldest commands
            }
            for (int i = 0; i < all.length; i += payload) {
                int n = Math.min(payload, all.length - i);
                byte[] part = new byte[n];
                System.arraycopy(all, i, part, 0, n);
                queue.addLast(part);
            }
        }
        pump();
    }

    /** One write at a time: Android drops a write that is started before the last one finished. */
    private void pump() {
        main.post(new Runnable() {
            @Override
            public void run() {
                byte[] part;
                synchronized (queue) {
                    if (writing && System.currentTimeMillis() - writeStarted > 500) writing = false;   // lost callback
                    if (writing || rx == null || gatt == null) return;
                    part = queue.pollFirst();
                    if (part == null) return;
                    writing = true;
                    writeStarted = System.currentTimeMillis();
                }
                boolean ok = false;
                try {
                    rx.setValue(part);
                    rx.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE);
                    ok = gatt.writeCharacteristic(rx);
                } catch (SecurityException e) {
                    ok = false;
                }
                if (!ok) {
                    synchronized (queue) {
                        writing = false;
                        queue.addFirst(part);
                    }
                    main.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            pump();
                        }
                    }, 15);
                }
            }
        });
    }

    @Override
    public void close() {
        closed = true;
        ready = false;
        main.removeCallbacksAndMessages(null);
        BluetoothGatt g = gatt;
        if (g != null) {
            try {
                g.disconnect();
            } catch (SecurityException ignored) {
                // nothing to do
            }
            // onConnectionStateChange(DISCONNECTED) closes it; close here too in case that never comes
            main.postDelayed(new Runnable() {
                @Override
                public void run() {
                    cleanup();
                }
            }, 600);
        }
    }

    private void cleanup() {
        ready = false;
        synchronized (queue) {
            queue.clear();
            writing = false;
        }
        BluetoothGatt g = gatt;
        gatt = null;
        rx = null;
        if (g != null) {
            try {
                g.close();
            } catch (SecurityException ignored) {
                // nothing to do
            }
        }
    }
}
