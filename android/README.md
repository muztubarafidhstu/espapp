# ESP Control, the Android app

The phone side of RafidEspApp. One full-screen WebView shows the app (the same screens as the design), and a small Kotlin layer talks to the ESP32:

| Link | Code | ESP sketch |
|---|---|---|
| Bluetooth LE (Nordic UART) | `EspLink.BleConn` | `rafidespapp_ble.h` |
| Bluetooth Classic (SPP) | `EspLink.ClassicConn` | `rafidespapp_bluetooth.h` (original ESP32 only) |
| Wi-Fi WebSocket | `EspLink.WifiConn` (OkHttp, bound to the Wi-Fi network) | `rafidespapp_wifi.h` |

Everything the app shows, the user guide included, is in `app/src/main/assets/www/` and works without internet.

## Get the APK

Every push builds it in GitHub Actions (workflow **Android app**). Open the run and download the `ESPControl-apk` artifact. A tag such as `1.0.0` also attaches `ESPControl.apk` to the release.

Without a signing key the release APK is signed with the debug key. That installs fine by hand, but every build from a new runner has a different key, so Android asks you to uninstall the old app before installing a new one. To sign with your own key, add these repository secrets: `ANDROID_KEYSTORE_BASE64` (the .jks file, base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

```sh
keytool -genkey -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias espcontrol
base64 -w0 release.jks     # paste into ANDROID_KEYSTORE_BASE64
```

## Build on your computer

Open the `android` folder in Android Studio, or run `./gradlew assembleDebug` with the Android SDK installed. The APK is in `app/build/outputs/apk/debug/`.

## Change the screens

`app/src/main/assets/www/Main.dc.html` holds the layout (top) and the logic (the `Component` class at the bottom). Open `index.html` from a local web server to try changes in a desktop browser; there only the Wi-Fi link works.

The **Library API reference** guide topic is generated from the top-level `README.md`. After you change the README, run:

```sh
python3 android/tools/readme_to_guide.py
```

CI fails if you forget.

## Page to native bridge

The page calls `window.EspNative.scan(mode)`, `connect(mode, address, name)`, `disconnect()`, `send(text)`, `vibrate(ms)`, `keepAwake(on)`, `copy(text)`, `openUrl(url)` and `appVersion()`. Native code answers through `window.espEvent({t: ...})` with `devices`, `scan`, `state`, `line`, `rssi` and `msg` events.
