package com.rafid.espcontrol

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothSocket
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Moves text lines between the phone and the ESP. Three links, one interface:
 *  - "ble":  Nordic UART service (RafidEspBLE)
 *  - "bt":   Bluetooth Classic serial port profile (RafidEspBluetooth)
 *  - "wifi": WebSocket, for example ws://192.168.4.1:81 (RafidEspWiFi)
 *
 * Events go to the page as JSON: devices, scan, state, line and rssi.
 * Bluetooth calls are made only after MainActivity has checked the permissions.
 */
@SuppressLint("MissingPermission")
class EspLink(private val ctx: Context, private val emit: (String) -> Unit) {

    val adapter: BluetoothAdapter? =
        (ctx.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

    private val main = Handler(Looper.getMainLooper())
    private val writer: ExecutorService = Executors.newSingleThreadExecutor()
    private val lock = Any()

    @Volatile private var conn: Conn? = null
    private var generation = 0              // bumps on every connect, so late callbacks of an old link are ignored

    // ------------------------------------------------------------------ events to the page

    private fun event(t: String, fill: JSONObject.() -> Unit = {}) {
        val o = JSONObject().put("t", t)
        o.fill()
        emit(o.toString())
    }

    private fun state(state: String, name: String = "", msg: String = "") =
        event("state") { put("state", state); put("name", name); put("msg", msg) }

    // ------------------------------------------------------------------ scanning

    private data class Found(val name: String, val addr: String, var rssi: Int?, val bonded: Boolean, val nus: Boolean)

    private val found = LinkedHashMap<String, Found>()
    private var scanMode = ""
    private var bleScanning = false
    private var classicReceiver: BroadcastReceiver? = null
    private val stopScanLater = Runnable { stopScan() }

    fun scan(mode: String) {
        stopScan()
        val a = adapter ?: return
        found.clear()
        scanMode = mode
        if (mode == "bt") {
            // paired devices first; discovery adds the rest
            try {
                a.bondedDevices?.forEach { d ->
                    if (d.type != BluetoothDevice.DEVICE_TYPE_LE) found[d.address] = Found(d.name ?: d.address, d.address, null, true, false)
                }
            } catch (e: SecurityException) { /* listed as empty */ }
            val r = object : BroadcastReceiver() {
                override fun onReceive(c: Context, i: Intent) {
                    when (i.action) {
                        BluetoothDevice.ACTION_FOUND -> {
                            val d: BluetoothDevice = deviceOf(i) ?: return
                            if (d.type == BluetoothDevice.DEVICE_TYPE_LE) return
                            val rssi = i.getShortExtra(BluetoothDevice.EXTRA_RSSI, Short.MIN_VALUE).toInt()
                            val old = found[d.address]
                            val name = d.name ?: old?.name ?: return     // unnamed devices are rarely an ESP
                            found[d.address] = Found(name, d.address, if (rssi == Short.MIN_VALUE.toInt()) null else rssi, old?.bonded ?: false, false)
                            publish(true)
                        }
                        BluetoothAdapter.ACTION_DISCOVERY_FINISHED -> stopScan()
                    }
                }
            }
            classicReceiver = r
            val f = IntentFilter().apply {
                addAction(BluetoothDevice.ACTION_FOUND)
                addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED)
            }
            if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(r, f, Context.RECEIVER_EXPORTED) else ctx.registerReceiver(r, f)
            val started = try { a.startDiscovery() } catch (e: SecurityException) { false }
            publish(started)
            if (!started) event("scan") { put("on", false); put("msg", "Could not search for new devices. Paired devices are listed; pair new ones in Android Bluetooth settings.") }
            main.postDelayed(stopScanLater, 15000)
        } else {
            val scanner = a.bluetoothLeScanner
            if (scanner == null) {
                event("scan") { put("on", false); put("msg", "Bluetooth LE is not available. Is Bluetooth on?"); put("err", true) }
                return
            }
            val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
            try {
                scanner.startScan(null, settings, bleScan)
                bleScanning = true
                publish(true)
                main.postDelayed(stopScanLater, 10000)
            } catch (e: Exception) {
                event("scan") { put("on", false); put("msg", "BLE scan failed: ${e.message}"); put("err", true) }
            }
        }
    }

    private fun deviceOf(i: Intent): BluetoothDevice? =
        if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
        else @Suppress("DEPRECATION") i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)

    private val bleScan = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            val d = result.device
            val rec = result.scanRecord
            val nus = rec?.serviceUuids?.contains(ParcelUuid(NUS_SERVICE)) == true
            val name = rec?.deviceName ?: d.name
            if (name == null && !nus) return                 // skip anonymous beacons
            found[d.address] = Found(name ?: "ESP (BLE)", d.address, result.rssi, false, nus)
            publish(true)
        }

        override fun onScanFailed(errorCode: Int) {
            bleScanning = false
            event("scan") { put("on", false); put("msg", "BLE scan failed (code $errorCode). Switch Bluetooth off and on, then scan again."); put("err", true) }
        }
    }

    private var lastPublish = 0L
    private fun publish(scanning: Boolean) {
        val now = System.currentTimeMillis()
        if (scanning && now - lastPublish < 300) return       // a busy room gives many results a second
        lastPublish = now
        val list = JSONArray()
        found.values
            .sortedWith(compareByDescending<Found> { it.nus }.thenByDescending { it.bonded }.thenByDescending { it.rssi ?: -999 })
            .forEach { f ->
                list.put(JSONObject().put("name", f.name).put("addr", f.addr).put("rssi", f.rssi ?: JSONObject.NULL).put("bonded", f.bonded).put("nus", f.nus))
            }
        val mode = scanMode
        event("devices") { put("mode", mode); put("list", list); put("scanning", scanning) }
    }

    fun stopScan() {
        main.removeCallbacks(stopScanLater)
        val a = adapter
        if (bleScanning) {
            bleScanning = false
            try { a?.bluetoothLeScanner?.stopScan(bleScan) } catch (e: Exception) { }
        }
        classicReceiver?.let {
            classicReceiver = null
            try { ctx.unregisterReceiver(it) } catch (e: Exception) { }
            try { a?.cancelDiscovery() } catch (e: Exception) { }
        }
        if (scanMode.isNotEmpty()) {
            lastPublish = 0
            publish(false)
        }
    }

    // ------------------------------------------------------------------ connections

    private interface Conn {
        fun send(text: String): Boolean
        fun close()
    }

    fun connect(mode: String, address: String, name: String) {
        stopScan()
        disconnect()
        val gen = synchronized(lock) { ++generation }
        state("connecting", name, "Connecting to $name...")
        when (mode) {
            "wifi" -> conn = WifiConn(gen, address, name)
            "bt" -> conn = ClassicConn(gen, address, name)
            else -> conn = BleConn(gen, address, name)
        }
    }

    fun disconnect() {
        val c = conn
        conn = null
        synchronized(lock) { generation++ }
        main.removeCallbacks(rssiTick)
        c?.close()
    }

    fun send(text: String): Boolean = conn?.send(text) ?: false

    fun close() {
        stopScan()
        disconnect()
        writer.shutdownNow()
    }

    private fun current(gen: Int) = synchronized(lock) { gen == generation }

    /** Splits received bytes into lines; a line ends at LF, CR or CR+LF. */
    private inner class LineSplitter(private val gen: Int) {
        private val sb = StringBuilder()
        fun feed(s: String) {
            for (ch in s) {
                if (ch == '\n' || ch == '\r') flush() else if (sb.length < 256) sb.append(ch)
            }
        }
        fun flush() {
            if (sb.isEmpty()) return
            val line = sb.toString()
            sb.setLength(0)
            if (current(gen)) event("line") { put("s", line) }
        }
    }

    private fun lost(gen: Int, msg: String) {
        if (!current(gen)) return
        conn = null
        synchronized(lock) { generation++ }
        main.removeCallbacks(rssiTick)
        state("disconnected", "", msg)
    }

    // ---- RSSI once every 2 s (BLE reads it from the link, Wi-Fi from the phone's Wi-Fi)
    private var rssiReader: (() -> Unit)? = null
    private val rssiTick = object : Runnable {
        override fun run() {
            rssiReader?.invoke()
            main.postDelayed(this, 2000)
        }
    }

    private fun startRssi(reader: () -> Unit) {
        rssiReader = reader
        main.removeCallbacks(rssiTick)
        main.postDelayed(rssiTick, 500)
    }

    // ------------------------------------------------------------------ Bluetooth Classic

    private inner class ClassicConn(private val gen: Int, address: String, private val name: String) : Conn {
        @Volatile private var socket: BluetoothSocket? = null
        @Volatile private var closed = false

        init {
            Thread({
                val a = adapter
                if (a == null) { fail("This phone has no Bluetooth."); return@Thread }
                try { a.cancelDiscovery() } catch (e: Exception) { }
                val dev = try { a.getRemoteDevice(address) } catch (e: IllegalArgumentException) { fail("Not a Bluetooth address: $address"); return@Thread }
                val s = openSocket(dev)
                if (s == null) {
                    fail("Could not connect to $name. Is the ESP on and running a Bluetooth Classic sketch? On an S3 or C3 use BLE.")
                    return@Thread
                }
                socket = s
                if (closed || !current(gen)) { try { s.close() } catch (e: IOException) { }; return@Thread }
                state("connected", name)
                val split = LineSplitter(gen)
                val buf = ByteArray(512)
                try {
                    val input = s.inputStream
                    while (!closed) {
                        val n = input.read(buf)
                        if (n < 0) break
                        split.feed(String(buf, 0, n, Charsets.UTF_8))
                    }
                } catch (e: IOException) { /* link dropped */ }
                if (!closed) lost(gen, "Connection to $name lost")
            }, "bt-classic").start()
        }

        private fun openSocket(dev: BluetoothDevice): BluetoothSocket? {
            // the standard SPP socket first, then the insecure one (no pairing), then channel 1 directly
            val tries = listOf<() -> BluetoothSocket>(
                { dev.createRfcommSocketToServiceRecord(SPP_UUID) },
                { dev.createInsecureRfcommSocketToServiceRecord(SPP_UUID) },
                { dev.javaClass.getMethod("createRfcommSocket", Int::class.javaPrimitiveType).invoke(dev, 1) as BluetoothSocket }
            )
            for (make in tries) {
                if (closed || !current(gen)) return null
                val s = try { make() } catch (e: Exception) { null } ?: continue
                try {
                    s.connect()
                    return s
                } catch (e: IOException) {
                    try { s.close() } catch (x: IOException) { }
                } catch (e: SecurityException) {
                    return null
                }
            }
            return null
        }

        private fun fail(msg: String) {
            if (current(gen)) { conn = null; state("failed", name, msg) }
        }

        override fun send(text: String): Boolean {
            val s = socket ?: return false
            if (closed) return false
            return try {
                writer.execute {
                    try { s.outputStream.write(text.toByteArray(Charsets.UTF_8)); s.outputStream.flush() } catch (e: IOException) { lost(gen, "Connection to $name lost") }
                }
                true
            } catch (e: java.util.concurrent.RejectedExecutionException) {
                false
            }
        }

        override fun close() {
            closed = true
            try { socket?.close() } catch (e: IOException) { }
        }
    }

    // ------------------------------------------------------------------ Bluetooth LE (Nordic UART)

    private inner class BleConn(private val gen: Int, address: String, private val name: String) : Conn {
        @Volatile private var gatt: BluetoothGatt? = null
        @Volatile private var rx: BluetoothGattCharacteristic? = null      // phone writes here (6E400002)
        @Volatile private var ready = false
        @Volatile private var closed = false
        private var chunk = 20
        private val queue = ArrayDeque<ByteArray>()
        private var writing = false
        private val split = LineSplitter(gen)
        private val timeout = Runnable { if (!ready && current(gen)) { fail("No answer from $name. Is the ESP running a BLE sketch, and close enough?"); close() } }

        private fun fail(msg: String) {
            main.removeCallbacks(timeout)
            if (current(gen)) { conn = null; state("failed", name, msg) }
        }

        private val cb = object : BluetoothGattCallback() {
            override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
                if (closed) return
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    main.post { if (!g.requestMtu(185)) g.discoverServices() }
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                    g.close()
                    if (ready) lost(gen, "Connection to $name lost") else fail("Could not connect to $name (status $status). Try again, or switch Bluetooth off and on.")
                }
            }

            override fun onMtuChanged(g: BluetoothGatt, mtu: Int, status: Int) {
                if (status == BluetoothGatt.GATT_SUCCESS) chunk = (mtu - 3).coerceIn(20, 180)
                main.post { g.discoverServices() }
            }

            override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
                val svc = g.getService(NUS_SERVICE)
                val rxc = svc?.getCharacteristic(NUS_RX)
                val txc = svc?.getCharacteristic(NUS_TX)
                if (rxc == null || txc == null) {
                    fail("$name has no ESP Control (Nordic UART) service. Flash a sketch that uses rafidespapp_ble.h.")
                    close()
                    return
                }
                rx = rxc
                rxc.writeType = if (rxc.properties and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE != 0)
                    BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE else BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
                g.setCharacteristicNotification(txc, true)
                val cccd = txc.getDescriptor(CCCD)
                if (cccd == null) { becomeReady(g); return }
                val ok = if (Build.VERSION.SDK_INT >= 33) {
                    g.writeDescriptor(cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == BluetoothStatusCodesSuccess
                } else {
                    @Suppress("DEPRECATION")
                    cccd.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                    @Suppress("DEPRECATION")
                    g.writeDescriptor(cccd)
                }
                if (!ok) becomeReady(g)
            }

            override fun onDescriptorWrite(g: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
                becomeReady(g)
            }

            override fun onCharacteristicWrite(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
                synchronized(queue) { writing = false }
                pump()
            }

            // Android 13 and newer
            override fun onCharacteristicChanged(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray) {
                if (characteristic.uuid == NUS_TX) received(value)
            }

            // Android 12 and older
            @Deprecated("Replaced by the ByteArray version on Android 13")
            override fun onCharacteristicChanged(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
                if (Build.VERSION.SDK_INT >= 33) return
                @Suppress("DEPRECATION")
                val v = characteristic.value ?: return
                if (characteristic.uuid == NUS_TX) received(v)
            }

            override fun onReadRemoteRssi(g: BluetoothGatt, rssi: Int, status: Int) {
                if (status == BluetoothGatt.GATT_SUCCESS && current(gen)) event("rssi") { put("v", rssi) }
            }
        }

        // after cb, so the callback object exists when connectGatt runs
        init {
            val a = adapter
            val dev = try { a?.getRemoteDevice(address) } catch (e: IllegalArgumentException) { null }
            if (dev == null) {
                fail("Not a Bluetooth address: $address")
            } else {
                gatt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) dev.connectGatt(ctx, false, cb, BluetoothDevice.TRANSPORT_LE)
                else dev.connectGatt(ctx, false, cb)
                main.postDelayed(timeout, 12000)
            }
        }

        private fun received(v: ByteArray) {
            // one notification is one line, or a piece of a long one; the ESP ends each line with \n
            split.feed(String(v, Charsets.UTF_8))
        }

        private fun becomeReady(g: BluetoothGatt) {
            if (ready || closed) return
            ready = true
            main.removeCallbacks(timeout)
            if (!current(gen)) return
            state("connected", name)
            startRssi { if (!closed) try { g.readRemoteRssi() } catch (e: Exception) { } }
        }

        override fun send(text: String): Boolean {
            if (!ready || closed) return false
            val bytes = text.toByteArray(Charsets.UTF_8)
            synchronized(queue) {
                if (queue.size > 64) queue.clear()                  // the link is stuck: drop old commands, keep new ones
                var i = 0
                while (i < bytes.size) {
                    val end = minOf(bytes.size, i + chunk)
                    queue.addLast(bytes.copyOfRange(i, end))
                    i = end
                }
            }
            main.post { pump() }
            return true
        }

        private fun pump() {
            val g = gatt ?: return
            val c = rx ?: return
            val next: ByteArray
            synchronized(queue) {
                if (writing || queue.isEmpty()) return
                next = queue.removeFirst()
                writing = true
            }
            val ok = if (Build.VERSION.SDK_INT >= 33) {
                g.writeCharacteristic(c, next, c.writeType) == BluetoothStatusCodesSuccess
            } else {
                @Suppress("DEPRECATION")
                c.value = next
                @Suppress("DEPRECATION")
                g.writeCharacteristic(c)
            }
            if (!ok) {
                // the stack was busy: try again shortly
                synchronized(queue) { writing = false; queue.addFirst(next) }
                main.postDelayed({ pump() }, 15)
            }
        }

        override fun close() {
            closed = true
            main.removeCallbacks(timeout)
            val g = gatt
            gatt = null
            try { g?.disconnect() } catch (e: Exception) { }
            try { g?.close() } catch (e: Exception) { }
        }
    }

    // ------------------------------------------------------------------ Wi-Fi WebSocket

    private inner class WifiConn(private val gen: Int, url: String, private val name: String) : Conn {
        @Volatile private var ws: WebSocket? = null
        @Volatile private var open = false
        @Volatile private var closed = false

        init {
            val builder = OkHttpClient.Builder()
                .connectTimeout(6, TimeUnit.SECONDS)
                .readTimeout(0, TimeUnit.MILLISECONDS)
                .pingInterval(5, TimeUnit.SECONDS)
            // The ESP's own network has no internet, so Android may send traffic over mobile data.
            // Use the Wi-Fi network's sockets so commands go to the ESP.
            wifiNetwork()?.let { builder.socketFactory(it.socketFactory) }
            val client = builder.build()
            val request = try { Request.Builder().url(url.replace(Regex("^ws://", RegexOption.IGNORE_CASE), "http://").replace(Regex("^wss://", RegexOption.IGNORE_CASE), "https://")).build() } catch (e: IllegalArgumentException) { null }
            if (request == null) {
                if (current(gen)) { conn = null; state("failed", name, "Not a valid address: $url") }
            } else {
                ws = client.newWebSocket(request, object : WebSocketListener() {
                    private val split = LineSplitter(gen)
                    override fun onOpen(webSocket: WebSocket, response: Response) {
                        open = true
                        if (!current(gen)) { webSocket.close(1000, null); return }
                        state("connected", name)
                        startRssi { wifiRssi()?.let { r -> event("rssi") { put("v", r) } } }
                    }

                    override fun onMessage(webSocket: WebSocket, text: String) {
                        split.feed(text)
                        split.flush()                                  // one WebSocket message is one line
                    }

                    override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                        if (!closed) lost(gen, "$name closed the connection")
                    }

                    override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                        if (closed) return
                        if (open) lost(gen, "Connection to $name lost")
                        else if (current(gen)) {
                            conn = null
                            state("failed", name, "Could not reach $url. Join the ESP's Wi-Fi network on this phone first, then try again.")
                        }
                    }
                })
            }
        }

        override fun send(text: String): Boolean {
            val w = ws ?: return false
            if (!open || closed) return false
            return w.send(text)
        }

        override fun close() {
            closed = true
            try { ws?.close(1000, null) } catch (e: Exception) { }
            ws = null
        }
    }

    private fun wifiNetwork(): android.net.Network? {
        val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return null
        @Suppress("DEPRECATION")
        return cm.allNetworks.firstOrNull { n -> cm.getNetworkCapabilities(n)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true }
    }

    private fun wifiRssi(): Int? = try {
        val wm = ctx.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        @Suppress("DEPRECATION")
        val r = wm.connectionInfo?.rssi
        if (r == null || r <= -127) null else r
    } catch (e: Exception) {
        null
    }

    companion object {
        val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
        val NUS_SERVICE: UUID = UUID.fromString("6E400001-B5A3-F393-E0A9-E50E24DCCA9E")
        val NUS_RX: UUID = UUID.fromString("6E400002-B5A3-F393-E0A9-E50E24DCCA9E")
        val NUS_TX: UUID = UUID.fromString("6E400003-B5A3-F393-E0A9-E50E24DCCA9E")
        val CCCD: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
        const val BluetoothStatusCodesSuccess = 0     // android.bluetooth.BluetoothStatusCodes.SUCCESS (API 33)
    }
}
