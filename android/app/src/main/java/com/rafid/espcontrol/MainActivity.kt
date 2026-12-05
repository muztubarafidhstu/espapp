package com.rafid.espcontrol

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.bluetooth.BluetoothAdapter
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/**
 * One full-screen WebView shows the app (assets/www, the same UI as the design), and
 * [EspLink] moves text lines to and from the ESP over BLE, Bluetooth Classic or Wi-Fi.
 * The page calls the methods of [Bridge] as window.EspNative, and receives events through
 * window.espEvent({...}).
 */
class MainActivity : Activity() {

    private lateinit var web: WebView
    private lateinit var link: EspLink
    private var pageReady = false

    // a scan or connect that waits for the user to grant a permission or switch Bluetooth on
    private var pending: (() -> Unit)? = null

    private val assetLoader by lazy {
        WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        web.setBackgroundColor(0xFF070B1F.toInt())
        setContentView(web)
        drawEdgeToEdge()
        applyInsets(web)

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            textZoom = 100
            allowFileAccess = false
            allowContentAccess = false
        }
        web.isVerticalScrollBarEnabled = false
        web.isHorizontalScrollBarEnabled = false
        web.overScrollMode = View.OVER_SCROLL_NEVER

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == ASSET_HOST) return false
                openExternal(request.url.toString())
                return true
            }

            override fun onPageFinished(view: WebView, url: String) {
                pageReady = true
            }
        }

        link = EspLink(this) { json -> runOnUiThread { emit(json) } }
        web.addJavascriptInterface(Bridge(), "EspNative")
        web.loadUrl("https://$ASSET_HOST/assets/www/index.html")
    }

    private fun emit(json: String) {
        if (!pageReady || isFinishing) return
        web.evaluateJavascript("window.espEvent && window.espEvent($json)", null)
    }

    private fun emitMsg(msg: String, err: Boolean = true) {
        emit(JSONObject().put("t", "msg").put("msg", msg).put("err", err).toString())
    }

    /** Same layout on every Android version: the page pads itself in [applyInsets]. */
    private fun drawEdgeToEdge() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        }
    }

    /** Keeps the page clear of the status bar, the navigation bar and the keyboard. */
    private fun applyInsets(v: View) {
        v.setOnApplyWindowInsetsListener { view, insets ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val b = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime() or WindowInsets.Type.displayCutout())
                view.setPadding(b.left, b.top, b.right, b.bottom)
            } else {
                @Suppress("DEPRECATION")
                view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            }
            insets
        }
    }

    @Deprecated("Activity.onBackPressed still runs on every Android version this app supports")
    override fun onBackPressed() {
        web.evaluateJavascript("(window.espBack ? window.espBack() : false) === true") { handled ->
            if (handled != "true") {
                @Suppress("DEPRECATION")
                super.onBackPressed()
            }
        }
    }

    override fun onDestroy() {
        link.close()
        web.removeJavascriptInterface("EspNative")
        web.destroy()
        super.onDestroy()
    }

    // ---- permissions and Bluetooth on/off ---------------------------------------------------

    private fun neededPermissions(): Array<String> =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
        } else {
            arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
        }

    private fun missingPermissions(): List<String> =
        neededPermissions().filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }

    /** Runs [action] once Bluetooth permissions are granted and Bluetooth is on. */
    private fun withBluetooth(action: () -> Unit) {
        val missing = missingPermissions()
        if (missing.isNotEmpty()) {
            pending = action
            requestPermissions(missing.toTypedArray(), REQ_PERMS)
            return
        }
        val adapter = link.adapter
        if (adapter == null) {
            emitMsg("This phone has no Bluetooth. Use Wi-Fi instead.")
            emit(JSONObject().put("t", "scan").put("on", false).toString())
            return
        }
        if (!adapter.isEnabled) {
            pending = action
            try {
                @Suppress("DEPRECATION")
                startActivityForResult(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), REQ_BT_ON)
            } catch (e: SecurityException) {
                pending = null
                emitMsg("Switch Bluetooth on in Android settings, then try again.")
            } catch (e: ActivityNotFoundException) {
                pending = null
                emitMsg("Switch Bluetooth on in Android settings, then try again.")
            }
            return
        }
        action()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != REQ_PERMS) return
        val action = pending
        pending = null
        if (missingPermissions().isEmpty() && action != null) {
            withBluetooth(action)
        } else {
            emit(JSONObject().put("t", "scan").put("on", false).toString())
            emit(JSONObject().put("t", "state").put("state", "failed").put("msg", permissionText()).toString())
        }
    }

    private fun permissionText(): String =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
            "Bluetooth needs the Nearby devices permission. Allow it in Android Settings > Apps > ESP Control > Permissions."
        else
            "Android needs the Location permission to list Bluetooth devices. Allow it in Android Settings > Apps > ESP Control > Permissions."

    @Deprecated("startActivityForResult is enough for the one Bluetooth-on request")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_BT_ON) return
        val action = pending
        pending = null
        if (link.adapter?.isEnabled == true && action != null) {
            action()
        } else {
            emit(JSONObject().put("t", "scan").put("on", false).toString())
            emit(JSONObject().put("t", "state").put("state", "failed").put("msg", "Bluetooth is off. Switch it on to connect.").toString())
        }
    }

    private fun openExternal(url: String) {
        try {
            val intent = if (url.startsWith("tel:")) Intent(Intent.ACTION_DIAL, Uri.parse(url)) else Intent(Intent.ACTION_VIEW, Uri.parse(url))
            startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            emitMsg("No app on this phone can open $url")
        }
    }

    private fun vibrate(ms: Long) {
        try {
            val v: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            if (v == null || !v.hasVibrator()) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                v.vibrate(ms)
            }
        } catch (e: Exception) {
            // no vibration is not worth an error
        }
    }

    /** The page calls these as window.EspNative.*. They run on a WebView thread, not the UI thread. */
    inner class Bridge {
        @JavascriptInterface
        fun scan(mode: String) {
            runOnUiThread {
                if (mode == "wifi") return@runOnUiThread
                withBluetooth { link.scan(mode) }
            }
        }

        @JavascriptInterface
        fun stopScan() {
            runOnUiThread { link.stopScan() }
        }

        @JavascriptInterface
        fun connect(mode: String, address: String, name: String?) {
            runOnUiThread {
                if (mode == "wifi") link.connect(mode, address, name ?: address)
                else withBluetooth { link.connect(mode, address, name ?: address) }
            }
        }

        @JavascriptInterface
        fun disconnect() {
            link.disconnect()
        }

        @JavascriptInterface
        fun send(text: String): Boolean = link.send(text)

        @JavascriptInterface
        fun vibrate(ms: Int) {
            this@MainActivity.vibrate(ms.coerceIn(1, 200).toLong())
        }

        @JavascriptInterface
        fun keepAwake(on: Boolean) {
            runOnUiThread {
                if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }

        @JavascriptInterface
        fun copy(text: String): Boolean = try {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("ESP Control", text))
            true
        } catch (e: Exception) {
            false
        }

        @JavascriptInterface
        fun openUrl(url: String) {
            if (url.startsWith("https://") || url.startsWith("tel:")) runOnUiThread { openExternal(url) }
        }

        @JavascriptInterface
        fun appVersion(): String = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
        } catch (e: Exception) {
            "1.0.0"
        }
    }

    companion object {
        private const val ASSET_HOST = "appassets.androidplatform.net"
        private const val REQ_PERMS = 1
        private const val REQ_BT_ON = 2
    }
}
