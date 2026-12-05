package com.rafid.espcontrol;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.Charset;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.SocketFactory;

/**
 * A small WebSocket client (RFC 6455, text frames) for the ESP's WebSocketsServer on port 81.
 * No Android classes are used, so it can be tested on a PC. It takes a SocketFactory so the
 * connection can be forced over the Wi-Fi network even when that network has no internet.
 */
final class WsClient {
    interface Handler {
        void onOpen();

        void onText(String text);

        void onClose(String reason);
    }

    private static final String GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final Charset ASCII = Charset.forName("US-ASCII");
    private static final int MAX_PAYLOAD = 1 << 20;

    private final String host;
    private final int port;
    private final SocketFactory factory;
    private final Handler handler;
    private final SecureRandom random = new SecureRandom();
    private final Object writeLock = new Object();
    private final AtomicBoolean closedOnce = new AtomicBoolean(false);
    private final ExecutorService sender = Executors.newSingleThreadExecutor(new ThreadFactory() {
        @Override
        public Thread newThread(Runnable r) {
            Thread t = new Thread(r, "ws-send");
            t.setDaemon(true);
            return t;
        }
    });

    private volatile Socket socket;
    private volatile OutputStream out;
    private volatile boolean open = false;
    private volatile boolean closing = false;

    WsClient(String host, int port, SocketFactory factory, Handler handler) {
        this.host = host;
        this.port = port;
        this.factory = factory;
        this.handler = handler;
    }

    /** Connects on a background thread. The handler is told when it is open or closed. */
    void start() {
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                runConnection();
            }
        }, "ws-client");
        t.setDaemon(true);
        t.start();
    }

    boolean isOpen() {
        return open;
    }

    /** Sends one text message, in order, from a background thread. */
    void sendText(final String text) {
        if (!open) return;
        try {
            sender.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        sendFrame(0x1, text.getBytes(UTF8));
                    } catch (IOException e) {
                        finish("send failed: " + e.getMessage());
                    }
                }
            });
        } catch (RuntimeException rejected) {
            // already closed
        }
    }

    void close() {
        closing = true;
        if (open) {
            try {
                sendFrame(0x8, new byte[0]);
            } catch (IOException ignored) {
                // closing anyway
            }
        }
        finish("closed");
    }

    // ---------------------------------------------------------------------------------------

    private void runConnection() {
        try {
            Socket s = factory.createSocket();
            socket = s;
            s.setTcpNoDelay(true);
            s.setKeepAlive(true);
            s.connect(new InetSocketAddress(host, port), 5000);
            out = s.getOutputStream();
            InputStream rawIn = new BufferedInputStream(s.getInputStream(), 2048);

            byte[] keyBytes = new byte[16];
            random.nextBytes(keyBytes);
            String key = base64(keyBytes);
            String req = "GET / HTTP/1.1\r\n"
                    + "Host: " + host + ":" + port + "\r\n"
                    + "Upgrade: websocket\r\n"
                    + "Connection: Upgrade\r\n"
                    + "Sec-WebSocket-Key: " + key + "\r\n"
                    + "Sec-WebSocket-Version: 13\r\n\r\n";
            synchronized (writeLock) {
                out.write(req.getBytes(ASCII));
                out.flush();
            }

            String head = readHeader(rawIn);
            if (!head.startsWith("HTTP/1.1 101") && !head.startsWith("HTTP/1.0 101")) {
                throw new IOException("the ESP did not accept the WebSocket (" + firstLine(head) + ")");
            }
            String accept = headerValue(head, "sec-websocket-accept");
            String want = base64(MessageDigest.getInstance("SHA-1").digest((key + GUID).getBytes(ASCII)));
            if (accept == null || !accept.equals(want)) {
                throw new IOException("bad WebSocket handshake answer");
            }

            open = true;
            handler.onOpen();
            readLoop(new DataInputStream(rawIn));
            finish(closing ? "closed" : "the ESP closed the connection");
        } catch (Exception e) {
            finish(closing ? "closed" : describe(e));
        }
    }

    private void readLoop(DataInputStream in) throws IOException {
        ByteArrayOutputStream fragments = null;
        while (!closing) {
            int b0 = in.read();
            if (b0 < 0) return;
            int b1 = in.read();
            if (b1 < 0) return;
            boolean fin = (b0 & 0x80) != 0;
            int op = b0 & 0x0F;
            boolean masked = (b1 & 0x80) != 0;
            long len = b1 & 0x7F;
            if (len == 126) {
                len = in.readUnsignedShort();
            } else if (len == 127) {
                len = in.readLong();
            }
            if (len < 0 || len > MAX_PAYLOAD) throw new IOException("frame too large");
            byte[] mask = null;
            if (masked) {
                mask = new byte[4];
                in.readFully(mask);
            }
            byte[] payload = new byte[(int) len];
            in.readFully(payload);
            if (mask != null) {
                for (int i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
            }
            switch (op) {
                case 0x1:   // text
                case 0x0:   // continuation
                    if (op == 0x1) fragments = new ByteArrayOutputStream();
                    if (fragments == null) break;
                    fragments.write(payload, 0, payload.length);
                    if (fin) {
                        String text = new String(fragments.toByteArray(), UTF8);
                        fragments = null;
                        handler.onText(text);
                    }
                    break;
                case 0x8:   // close
                    try {
                        sendFrame(0x8, new byte[0]);
                    } catch (IOException ignored) {
                        // the peer is gone anyway
                    }
                    return;
                case 0x9:   // ping: answer with the same bytes
                    sendFrame(0xA, payload);
                    break;
                default:    // pong, binary: ignored
                    break;
            }
        }
    }

    private void sendFrame(int opcode, byte[] payload) throws IOException {
        synchronized (writeLock) {
            OutputStream o = out;
            if (o == null) throw new IOException("not connected");
            int n = payload.length;
            ByteArrayOutputStream f = new ByteArrayOutputStream(n + 14);
            f.write(0x80 | opcode);
            if (n < 126) {
                f.write(0x80 | n);
            } else if (n < 65536) {
                f.write(0x80 | 126);
                f.write((n >> 8) & 0xFF);
                f.write(n & 0xFF);
            } else {
                f.write(0x80 | 127);
                for (int i = 7; i >= 0; i--) f.write((int) (((long) n >> (8 * i)) & 0xFF));
            }
            byte[] mask = new byte[4];
            random.nextBytes(mask);
            f.write(mask, 0, 4);
            for (int i = 0; i < n; i++) f.write(payload[i] ^ mask[i & 3]);
            o.write(f.toByteArray());
            o.flush();
        }
    }

    private void finish(String reason) {
        open = false;
        Socket s = socket;
        if (s != null) {
            try {
                s.close();
            } catch (IOException ignored) {
                // nothing to do
            }
        }
        sender.shutdownNow();
        if (closedOnce.compareAndSet(false, true)) {
            handler.onClose(reason);
        }
    }

    // ---- helpers -------------------------------------------------------------------------

    private static String readHeader(InputStream in) throws IOException {
        StringBuilder sb = new StringBuilder();
        int state = 0;   // counts the characters of \r\n\r\n seen so far
        while (sb.length() < 4096) {
            int c = in.read();
            if (c < 0) throw new IOException("the ESP closed the connection during the handshake");
            sb.append((char) c);
            if ((state == 0 || state == 2) && c == '\r') state++;
            else if ((state == 1 || state == 3) && c == '\n') state++;
            else state = (c == '\r') ? 1 : 0;
            if (state == 4) return sb.toString();
        }
        throw new IOException("handshake answer too long");
    }

    private static String firstLine(String head) {
        int i = head.indexOf('\r');
        return i > 0 ? head.substring(0, i) : head;
    }

    private static String headerValue(String head, String name) {
        for (String line : head.split("\r\n")) {
            int i = line.indexOf(':');
            if (i > 0 && line.substring(0, i).trim().toLowerCase(Locale.ROOT).equals(name)) {
                return line.substring(i + 1).trim();
            }
        }
        return null;
    }

    private static String describe(Exception e) {
        String m = e.getMessage();
        return (m == null || m.length() == 0) ? e.getClass().getSimpleName() : m;
    }

    private static final char[] B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();

    /** Standard Base64 with padding (java.util.Base64 needs Android 8). */
    static String base64(byte[] d) {
        StringBuilder sb = new StringBuilder(((d.length + 2) / 3) * 4);
        for (int i = 0; i < d.length; i += 3) {
            int b = (d[i] & 0xFF) << 16;
            if (i + 1 < d.length) b |= (d[i + 1] & 0xFF) << 8;
            if (i + 2 < d.length) b |= (d[i + 2] & 0xFF);
            sb.append(B64[(b >> 18) & 63]);
            sb.append(B64[(b >> 12) & 63]);
            sb.append(i + 1 < d.length ? B64[(b >> 6) & 63] : '=');
            sb.append(i + 2 < d.length ? B64[b & 63] : '=');
        }
        return sb.toString();
    }
}
