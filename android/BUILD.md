# ESP Control for Android: how to get the APK

This folder is the complete Android project for the ESP Control app (boards: ESP32 DevKit 30-pin, ESP32-S3, ESP32-C3; links: Bluetooth LE, Bluetooth Classic, Wi-Fi).
GitHub Actions builds the APK; you can also build it in Android Studio.

## Way 1. GitHub builds it for you (no Android Studio)

This project lives in the `android/` folder of https://github.com/muztubarafidhstu/espapp, and the workflow `.github/workflows/android.yml` builds it on every push.

1. Open the repository's Actions tab and pick the latest green **Android app** run (or click Run workflow).
2. Scroll to Artifacts at the bottom and download `ESPControl-apk` (a zip). Inside is `ESPControl.apk`.
3. A release tag such as `1.0.0` also attaches `ESPControl.apk` to the GitHub release.

If the run turns red, open it, click the red step, and send the last 30 lines of the log.

## Way 2. Android Studio

1. Install Android Studio (current version). Choose Open and pick this folder.
2. Let it sync. It downloads Gradle 8.7 and the Android 34 platform by itself.
3. Build menu, Build Bundle(s) / APK(s), Build APK(s). The file is `app/build/outputs/apk/debug/app-debug.apk`.

## Install on the phone

1. Copy `app-debug.apk` to the phone (WhatsApp to yourself, USB cable, Google Drive, anything).
2. Open it from the Files app. Android asks to allow installs from this source. Allow it.
3. Open ESP Control. The first time you scan or connect, Android asks for Bluetooth permission (Nearby devices on Android 12 and newer, Location on Android 11 and older). Allow it.
4. If Play Protect warns about an unknown app, choose Install anyway. The APK is signed with a debug key, which is normal for a self-built app.

## Which link to use for which board

| Board | Bluetooth Classic | Bluetooth LE | Wi-Fi |
|---|---|---|---|
| ESP32 DevKit 30-pin | yes | yes | yes |
| ESP32-S3 | no | yes | yes |
| ESP32-C3 | no | yes | yes |

The ESP32-S3 and ESP32-C3 have no Bluetooth Classic radio. That is a chip limit, so the app switches that choice off for them.

In the app: Settings, Board and link. Pick your board and link. The page shows the exact `#include` lines and the pin list for that board.

## On the ESP side

Install the `RafidEspApp` library (zip sent separately: Arduino IDE, Sketch, Include Library, Add .ZIP Library). Then:

```cpp
#include <rafidespapp.h>
#include <rafidespapp_auto.h>   // Classic on the DevKit, BLE on S3 and C3
```

To force a link, put one of these lines above the includes:

```cpp
#define RAFIDESPAPP_LINK_BLE
// or
#define RAFIDESPAPP_LINK_WIFI
```

Open the library examples (File, Examples, RafidEspApp). Pick `RcCarBluetooth` for the DevKit, `RcCarBLE` for any board, or `RcCarWiFi`. `AllInOne` shows every page working. The full guide is inside the app: Settings, User guide and documentation.

## Wi-Fi link

1. Phone joins the ESP's Wi-Fi (the ESP's own access point is `192.168.4.1`) or the same router as the ESP.
2. In ESP Control choose Wi-Fi, type the address (default port is 81), tap Connect.
3. Android may say "no internet" on the ESP's network. Stay connected. The app sends its traffic over that Wi-Fi, not over mobile data.

## Notes

- Package name: `com.rafid.espcontrol`. Minimum Android: 6.0 (API 23). Built for Android 14 (API 34).
- Updating: every GitHub build is signed with a new debug key, so Android will not install a new APK over an older one. Uninstall the old ESP Control first (saved page layouts and names are lost), then install the new APK. A fixed signing key can be added to the project later so updates keep your settings.
