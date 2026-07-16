# Build Android APK

## Prerequisites

- Node.js + pnpm installed
- Android Studio installed (with Android SDK)
- Java 17+ installed

## Steps to Build APK

### 1. Build the web app
```bash
cd artifacts/jadwal-ganti-oli
pnpm run build
```

### 2. Initialize Capacitor Android (first time only)
```bash
npx cap add android
```

### 3. Sync web build to Capacitor
```bash
npx cap sync android
```

### 4. Open in Android Studio
```bash
npx cap open android
```

Then in Android Studio:
- Build > Generate Signed Bundle / APK
- Choose APK
- Create or use existing keystore
- Build Release APK

### 5. Or build APK directly (debug)
```bash
npx cap run android
```

## Permissions Required

The app requires these Android permissions (already configured in AndroidManifest.xml after `cap add android`):
- `ACCESS_FINE_LOCATION` — GPS odometer tracking
- `ACCESS_COARSE_LOCATION` — fallback location
- `ACCESS_BACKGROUND_LOCATION` — background odometer (Android 10+)
- `FOREGROUND_SERVICE` — background GPS service
- `FOREGROUND_SERVICE_LOCATION` — Android 14+
- `RECEIVE_BOOT_COMPLETED` — restart background service on reboot
- `POST_NOTIFICATIONS` — service reminders (Android 13+)
- `VIBRATE` — notification feedback

## AndroidManifest.xml Additions

After running `npx cap add android`, add to `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.VIBRATE" />
```

## Background GPS Notes

- On web (PWA): GPS runs while the browser tab is open. Background is not supported.
- On Android (Capacitor): Background location requires `ACCESS_BACKGROUND_LOCATION` permission.
  - On Android 10+: User must manually grant "Allow all the time" in settings.
  - Odometer is saved to localStorage every 30 seconds while tracking is active.
  - If the app is killed, odometer progress up to the last save is preserved.

## Build Flavors

- **Debug APK**: No signing required, can be installed directly
- **Release APK**: Requires keystore signing, optimized and minified
