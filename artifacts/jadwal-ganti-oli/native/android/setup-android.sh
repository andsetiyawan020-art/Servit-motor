#!/usr/bin/env bash
# ============================================================
# setup-android.sh — Apply BackgroundGps native plugin to the Android project
#
# Run this AFTER `npx cap add android` from the jadwal-ganti-oli (Jadwal Service) directory.
# Usage:
#   cd artifacts/jadwal-ganti-oli
#   bash native/android/setup-android.sh
# ============================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
ANDROID_DIR="$APP_DIR/android"
MANIFEST="$ANDROID_DIR/app/src/main/AndroidManifest.xml"

echo "📁 App dir:     $APP_DIR"
echo "📁 Android dir: $ANDROID_DIR"
echo ""

# ── 1. Check android directory exists ───────────────────────────────────────
if [[ ! -d "$ANDROID_DIR" ]]; then
  echo "❌ android/ directory not found. Run 'npx cap add android' first."
  exit 1
fi
echo "✅ Android project found."

# ── 2. Find MainActivity.kt dynamically ─────────────────────────────────────
# Capacitor may place it under java/ or kotlin/, depending on version and config.
echo ""
echo "🔍 Searching for MainActivity.kt..."

MAIN_ACTIVITY="$(find "$ANDROID_DIR/app/src/main" -name "MainActivity.kt" 2>/dev/null | head -1)"

if [[ -z "$MAIN_ACTIVITY" ]]; then
  echo ""
  echo "❌ MainActivity.kt not found anywhere under:"
  echo "   $ANDROID_DIR/app/src/main"
  echo ""
  echo "   Contents of android/app/src/main:"
  find "$ANDROID_DIR/app/src/main" -maxdepth 4 -type f | sort
  echo ""
  echo "   Possible fixes:"
  echo "   1. Make sure 'npx cap add android' completed successfully."
  echo "   2. Check that capacitor.config.ts has the correct appId (com.jadwalgantiol.app)."
  echo "   3. Try: npx cap add android  (if android/ folder was created manually or is corrupted)"
  exit 1
fi

# Derive the Java package directory from MainActivity.kt's location
JAVA_PKG_DIR="$(dirname "$MAIN_ACTIVITY")"
echo "✅ MainActivity.kt found at: $MAIN_ACTIVITY"
echo "📁 Package dir: $JAVA_PKG_DIR"

# ── 3. Copy Kotlin source files into the same package dir ───────────────────
cp "$SCRIPT_DIR/BackgroundGpsService.kt" "$JAVA_PKG_DIR/BackgroundGpsService.kt"
cp "$SCRIPT_DIR/BackgroundGpsPlugin.kt"  "$JAVA_PKG_DIR/BackgroundGpsPlugin.kt"
echo "✅ Kotlin source files copied to $JAVA_PKG_DIR"

# ── 4. Detect the actual package name from MainActivity.kt ──────────────────
PACKAGE_NAME="$(grep -m1 '^package ' "$MAIN_ACTIVITY" | sed 's/package //' | tr -d '[:space:]')"
echo "📦 Package name: $PACKAGE_NAME"

# Update package declarations in copied files to match the actual package name
if [[ -n "$PACKAGE_NAME" && "$PACKAGE_NAME" != "com.jadwalgantiol.app" ]]; then
  sed -i "s|^package com.jadwalgantiol.app|package $PACKAGE_NAME|g" \
    "$JAVA_PKG_DIR/BackgroundGpsService.kt" \
    "$JAVA_PKG_DIR/BackgroundGpsPlugin.kt"
  echo "✅ Package name updated to $PACKAGE_NAME in Kotlin files"
fi

# ── 5. Register plugin in MainActivity.kt ───────────────────────────────────
if grep -q "BackgroundGpsPlugin" "$MAIN_ACTIVITY"; then
  echo "ℹ️  BackgroundGpsPlugin already registered in MainActivity.kt"
else
  # Detect if the file already has an onCreate override
  if grep -q "override fun onCreate" "$MAIN_ACTIVITY"; then
    # Insert registerPlugin() BEFORE super.onCreate()
    sed -i "s|super\.onCreate(savedInstanceState)|registerPlugin(BackgroundGpsPlugin::class.java)\n        super.onCreate(savedInstanceState)|" "$MAIN_ACTIVITY"
    echo "✅ registerPlugin() inserted before existing super.onCreate()"
  elif grep -q "class MainActivity" "$MAIN_ACTIVITY"; then
    # No onCreate yet — inject full override
    sed -i "s|class MainActivity : BridgeActivity() {|class MainActivity : BridgeActivity() {\n    override fun onCreate(savedInstanceState: android.os.Bundle?) {\n        registerPlugin(BackgroundGpsPlugin::class.java)\n        super.onCreate(savedInstanceState)\n    }|" "$MAIN_ACTIVITY"
    echo "✅ Full onCreate() override injected into MainActivity.kt"
  else
    echo "⚠️  Could not auto-patch MainActivity.kt."
    echo "   Add this manually inside the MainActivity class body:"
    echo ""
    echo "   override fun onCreate(savedInstanceState: android.os.Bundle?) {"
    echo "       registerPlugin(BackgroundGpsPlugin::class.java)"
    echo "       super.onCreate(savedInstanceState)"
    echo "   }"
  fi
fi

echo ""
cat "$MAIN_ACTIVITY"
echo ""

# ── 6. Patch AndroidManifest.xml ────────────────────────────────────────────
if [[ ! -f "$MANIFEST" ]]; then
  echo "❌ AndroidManifest.xml not found at $MANIFEST"
  exit 1
fi

add_permission() {
  local perm="$1"
  if ! grep -q "$perm" "$MANIFEST"; then
    sed -i "s|<application|<uses-permission android:name=\"$perm\" />\n    <application|" "$MANIFEST"
    echo "   + $perm"
  else
    echo "   ✓ $perm (already present)"
  fi
}

echo "📋 Adding permissions to AndroidManifest.xml..."
add_permission "android.permission.ACCESS_FINE_LOCATION"
add_permission "android.permission.ACCESS_COARSE_LOCATION"
add_permission "android.permission.ACCESS_BACKGROUND_LOCATION"
add_permission "android.permission.FOREGROUND_SERVICE"
add_permission "android.permission.FOREGROUND_SERVICE_LOCATION"
add_permission "android.permission.POST_NOTIFICATIONS"
add_permission "android.permission.WAKE_LOCK"
add_permission "android.permission.RECEIVE_BOOT_COMPLETED"

if ! grep -q "BackgroundGpsService" "$MANIFEST"; then
  sed -i 's|</application>|        <service\n            android:name=".BackgroundGpsService"\n            android:enabled="true"\n            android:exported="false"\n            android:foregroundServiceType="location" />\n    </application>|' "$MANIFEST"
  echo "✅ Service declaration added to AndroidManifest.xml"
else
  echo "ℹ️  Service already declared in AndroidManifest.xml"
fi

# ── 7. Gradle dependencies ──────────────────────────────────────────────────
BUILD_GRADLE="$ANDROID_DIR/app/build.gradle"
if [[ -f "$BUILD_GRADLE" ]]; then
  if ! grep -q "play-services-location" "$BUILD_GRADLE"; then
    sed -i 's/dependencies {/dependencies {\n    implementation "com.google.android.gms:play-services-location:21.3.0"/' "$BUILD_GRADLE"
    echo "✅ play-services-location added to app/build.gradle"
  else
    echo "ℹ️  play-services-location already in build.gradle"
  fi
  if ! grep -q "localbroadcastmanager" "$BUILD_GRADLE"; then
    sed -i 's/dependencies {/dependencies {\n    implementation "androidx.localbroadcastmanager:localbroadcastmanager:1.1.0"/' "$BUILD_GRADLE"
    echo "✅ localbroadcastmanager added to app/build.gradle"
  else
    echo "ℹ️  localbroadcastmanager already in build.gradle"
  fi
fi

echo ""
echo "🎉 Android setup complete!"
echo ""
echo "Next steps:"
echo "  1. Build web app:       pnpm run build"
echo "  2. Sync Capacitor:      npx cap sync android"
echo "  3. Open Android Studio: npx cap open android"
echo "  4. Build APK:           Build > Generate Signed Bundle/APK"
