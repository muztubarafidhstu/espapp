package com.rafid.espcontrol;

/** One connection to an ESP board. Callbacks may arrive on any thread. */
interface Link {
    interface Listener {
        /** state is "connecting", "connected", "disconnected" or "error". */
        void onState(String state, String message);

        /** One text line from the ESP, without the line end. */
        void onLine(String line);

        /** Signal strength in dBm. */
        void onRssi(int dbm);
    }

    void connect(String target);

    /** Sends one command line. The line end is added by the link. */
    void write(String line);

    void close();
}
