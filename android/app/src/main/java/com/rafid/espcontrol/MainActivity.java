package com.rafid.espcontrol;

import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.os.Bundle;
import android.util.Log;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** One full-screen WebView that shows the app, plus the bridge to Bluetooth and Wi-Fi. */
public class MainActivity extends Activity {
    private static final int BACKGROUND = 0xFF0B1020;

    private WebView web;
    private EspBridge bridge;
    private boolean pageReady = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(BACKGROUND);
        getWindow().setNavigationBarColor(BACKGROUND);

        web = new WebView(this);
        web.setBackgroundColor(BACKGROUND);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);          // the page comes from the app's own assets
        s.setTextZoom(100);                   // keep the layout the same whatever the phone's font size is
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.d("EspControlJS", m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }
        });

        bridge = new EspBridge(this, web);
        web.addJavascriptInterface(bridge, "Android");
        web.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (bridge != null) bridge.onPermissionResult(requestCode, permissions, grantResults);
    }

    /** The page decides what Back does (close a sheet, leave the guide). It calls Android.exit() when nothing is left. */
    @Override
    public void onBackPressed() {
        if (pageReady) {
            web.evaluateJavascript("window.Native&&window.Native.back&&window.Native.back()", null);
        } else {
            super.onBackPressed();
        }
    }

    /** Tell the page when the app leaves the screen, so it can stop the car. */
    @Override
    protected void onPause() {
        super.onPause();
        if (pageReady) web.evaluateJavascript("window.Native&&window.Native.paused&&window.Native.paused(true)", null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (pageReady) web.evaluateJavascript("window.Native&&window.Native.paused&&window.Native.paused(false)", null);
    }

    @Override
    protected void onDestroy() {
        if (bridge != null) bridge.shutdown();
        if (web != null) {
            web.removeJavascriptInterface("Android");
            web.destroy();
        }
        super.onDestroy();
    }
}
