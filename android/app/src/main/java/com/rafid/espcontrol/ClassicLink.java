package com.rafid.espcontrol;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.Charset;
import java.util.UUID;

/** Bluetooth Classic link: the serial port profile (SPP) of the original ESP32's BluetoothSerial. */
final class ClassicLink implements Link {
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final Charset UTF8 = Charset.forName("UTF-8");

    private final BluetoothAdapter adapter;
    private final Listener listener;
    private volatile BluetoothSocket socket;
    private volatile OutputStream out;
    private volatile boolean closed = false;
    private final Object writeLock = new Object();

    ClassicLink(BluetoothAdapter adapter, Listener listener) {
        this.adapter = adapter;
        this.listener = listener;
    }

    @Override
    public void connect(final String address) {
        listener.onState("connecting", address);
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                runConnection(address);
            }
        }, "classic-link");
        t.setDaemon(true);
        t.start();
    }

    private void runConnection(String address) {
        String error = null;
        for (int attempt = 0; attempt < 2 && !closed; attempt++) {
            try {
                adapter.cancelDiscovery();
                BluetoothDevice device = adapter.getRemoteDevice(address);
                BluetoothSocket s = device.createRfcommSocketToServiceRecord(SPP);
                socket = s;
                s.connect();
                out = s.getOutputStream();
                error = null;
                break;
            } catch (IOException e) {
                error = e.getMessage() == null ? "could not connect" : e.getMessage();
                closeSocket();
                try {
                    Thread.sleep(600);
                } catch (InterruptedException ie) {
                    return;
                }
            } catch (SecurityException e) {
                error = "Bluetooth permission was refused";
                break;
            } catch (IllegalArgumentException e) {
                error = "Not a Bluetooth address: " + address;
                break;
            }
        }
        if (closed) return;
        if (error != null) {
            listener.onState("error", error + ". Is the ESP on, in range, and running a Bluetooth Classic sketch?");
            return;
        }

        listener.onState("connected", "");
        LineSplitter splitter = new LineSplitter();
        LineSplitter.Sink sink = new LineSplitter.Sink() {
            @Override
            public void line(String text) {
                listener.onLine(text);
            }
        };
        byte[] buf = new byte[256];
        try {
            InputStream in = socket.getInputStream();
            while (!closed) {
                int n = in.read(buf);
                if (n < 0) break;
                splitter.feed(buf, n, sink);
            }
        } catch (IOException e) {
            // connection lost
        }
        closeSocket();
        if (closed) {
            listener.onState("disconnected", "");
        } else {
            listener.onState("error", "Bluetooth connection lost");
        }
    }

    @Override
    public void write(String line) {
        final OutputStream o = out;
        if (o == null) return;
        final byte[] data = (line + "\n").getBytes(UTF8);
        synchronized (writeLock) {
            try {
                o.write(data);
                o.flush();
            } catch (IOException e) {
                closeSocket();
            }
        }
    }

    @Override
    public void close() {
        closed = true;
        closeSocket();
    }

    private void closeSocket() {
        BluetoothSocket s = socket;
        socket = null;
        out = null;
        if (s != null) {
            try {
                s.close();
            } catch (IOException ignored) {
                // already closed
            }
        }
    }
}
