package com.rafid.espcontrol;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.Looper;
import javax.net.SocketFactory;

/** Wi-Fi link: a WebSocket to the ESP (default port 81), forced over the Wi-Fi network. */
final class WifiLink implements Link {
    private final Context ctx;
    private final Listener listener;
    private final Handler main = new Handler(Looper.getMainLooper());
    private WsClient ws;
    private volatile boolean closed = false;

    WifiLink(Context ctx, Listener listener) {
        this.ctx = ctx;
        this.listener = listener;
    }

    @Override
    public void connect(String target) {
        String host = target;
        int port = 81;
        int colon = target.lastIndexOf(':');
        if (colon > 0) {
            host = target.substring(0, colon);
            try {
                port = Integer.parseInt(target.substring(colon + 1).trim());
            } catch (NumberFormatException e) {
                listener.onState("error", "Bad port in " + target);
                return;
            }
        }
        host = host.trim();
        if (host.length() == 0) {
            listener.onState("error", "Type the ESP address, for example 192.168.4.1");
            return;
        }

        SocketFactory factory = wifiSocketFactory();
        if (factory == null) {
            listener.onState("error", "Phone is not on Wi-Fi. Join the ESP's network in Android settings first.");
            return;
        }
        listener.onState("connecting", host + ":" + port);
        ws = new WsClient(host, port, factory, new WsClient.Handler() {
            @Override
            public void onOpen() {
                listener.onState("connected", "");
                pollRssi();
            }

            @Override
            public void onText(String text) {
                for (String line : text.split("[\r\n]+")) {
                    String t = line.trim();
                    if (t.length() > 0) listener.onLine(t);
                }
            }

            @Override
            public void onClose(String reason) {
                if (closed) {
                    listener.onState("disconnected", "");
                } else {
                    listener.onState("error", reason);
                }
            }
        });
        ws.start();
    }

    @Override
    public void write(String line) {
        WsClient w = ws;
        if (w != null) w.sendText(line);
    }

    @Override
    public void close() {
        closed = true;
        WsClient w = ws;
        if (w != null) w.close();
        main.removeCallbacksAndMessages(null);
    }

    /** The Wi-Fi network's own socket factory, so traffic does not leak to mobile data when Wi-Fi has no internet. */
    @SuppressWarnings("deprecation")
    private SocketFactory wifiSocketFactory() {
        ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return SocketFactory.getDefault();
        Network[] all = cm.getAllNetworks();
        if (all != null) {
            for (Network n : all) {
                NetworkCapabilities caps = cm.getNetworkCapabilities(n);
                if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                    return n.getSocketFactory();
                }
            }
        }
        return null;
    }

    @SuppressWarnings("deprecation")
    private void pollRssi() {
        if (closed || ws == null || !ws.isOpen()) return;
        try {
            WifiManager wm = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            WifiInfo info = wm == null ? null : wm.getConnectionInfo();
            if (info != null && info.getRssi() > -127) listener.onRssi(info.getRssi());
        } catch (RuntimeException ignored) {
            // no permission or no Wi-Fi info: the signal tile just shows a dash
        }
        main.postDelayed(new Runnable() {
            @Override
            public void run() {
                pollRssi();
            }
        }, 2000);
    }
}
