package com.rafid.espcontrol;

/** Cuts a byte stream into text lines. A line ends with LF or CR; empty lines and over-long lines are dropped. */
final class LineSplitter {
    interface Sink {
        void line(String text);
    }

    static final int MAX = 200;

    private final StringBuilder sb = new StringBuilder();
    private boolean overflow = false;

    void feed(byte[] buf, int len, Sink sink) {
        for (int i = 0; i < len; i++) {
            feedChar((char) (buf[i] & 0xFF), sink);
        }
    }

    void feedChar(char c, Sink sink) {
        if (c == '\n' || c == '\r') {
            if (!overflow && sb.length() > 0) {
                String s = sb.toString();
                sb.setLength(0);
                sink.line(s);
            }
            sb.setLength(0);
            overflow = false;
        } else if (!overflow) {
            if (sb.length() < MAX) {
                sb.append(c);
            } else {
                overflow = true;
                sb.setLength(0);
            }
        }
    }
}
