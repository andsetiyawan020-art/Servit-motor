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
JAVA_PKG_DIR="$ANDROID_DIR/app/src/main/java/com/jadwalgantiol/app"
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

# ── 2. Copy Kotlin source files ─────────────────────────────────────────────
mkdir -p "$JAVA_PKG_DIR"

cp "$SCRIPT_DIR/BackgroundGpsService.kt" "$JAVA_PKG_DIR/BackgroundGpsService.kt"
cp "$SCRIPT_DIR/BackgroundGpsPlugin.kt"  "$JAVA_PKG_DIR/BackgroundGpsPlugin.kt"

echo "✅ Kotlin source files copied to $JAVA_PKG_DIR"

# ── 3. Register plugin in MainActivity.kt ───────────────────────────────────
MAIN_ACTIVITY="$JAVA_PKG_DIR/MainActivity.kt"

if [[ ! -f "$MAIN_ACTIVITY" ]]; then
  echo "❌ MainActivity.kt not found at $MAIN_ACTIVITY"
  exit 1
fi

# Check if already registered
if grep -q "BackgroundGpsPlugin" "$MAIN_ACTIVITY"; then
  echo "ℹ️  BackgroundGpsPlugin already registered in MainActivity.kt"
else
  # Insert registration inside the init block (Capacitor 5+ style)
  if grep -q "class MainActivity" "$MAIN_ACTIVITY"; then
    # Add import and registration
    sed -i 's/class MainActivity : BridgeActivity() {/import com.jadwalgantiol.app.BackgroundGpsPlugin\n\nclass MainActivity : BridgeActivity() {\n    override fun onCreate(savedInstanceState: android.os.Bundle?) {\n        registerPlugin(BackgroundGpsPlugin::class.java)\n        super.onCreate(savedInstanceState)\n    }/' "$MAIN_ACTIVITY" 2>/dev/null || \
    echo "⚠️  Could not auto-patch MainActivity.kt. Add manually:"
    echo "   registerPlugin(BackgroundGpsPlugin::class.java)"
  fi
fi

echo "✅ Plugin registered in MainActivity.kt"

# ── 4. Patch AndroidManifest.xml ────────────────────────────────────────────

if [[ ! -f "$MANIFEST" ]]; then
  echo "❌ AndroidManifest.xml not found at $MANIFEST"
  exit 1
fi

# Add permissions if not already present
add_permission() {
  local perm="$1"
  if ! grep -q "$perm" "$MANIFEST"; then
    # Insert before <application tag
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

# Add service declaration if not present
if ! grep -q "BackgroundGpsService" "$MANIFEST"; then
  sed -i 's|</application>|        <service\n            android:name=".BackgroundGpsService"\n            android:enabled="true"\n            android:exported="false"\n            android:foregroundServiceType="location" />\n    </application>|' "$MANIFEST"
  echo "✅ Service declaration added to AndroidManifest.xml"
else
  echo "ℹ️  Service already declared in AndroidManifest.xml"
fi

# ── 5. Add play-services-location to app/build.gradle ───────────────────────
BUILD_GRADLE="$ANDROID_DIR/app/build.gradle"
if [[ -f "$BUILD_GRADLE" ]]; then
  if ! grep -q "play-services-location" "$BUILD_GRADLE"; then
    sed -i 's/dependencies {/dependencies {\n    implementation "com.google.android.gms:play-services-location:21.3.0"/' "$BUILD_GRADLE"
    echo "✅ play-services-location added to app/build.gradle"
  else
    echo "ℹ️  play-services-location already in build.gradle"
  fi
fi

# ── 6. Add localbroadcastmanager to app/build.gradle ───────────────────────
if [[ -f "$BUILD_GRADLE" ]]; then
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
echo "  1. Build web app:     pnpm run build"
echo "  2. Sync Capacitor:    npx cap sync android"
echo "  3. Open Android Studio: npx cap open android"
echo "  4. Build APK:         Build > Generate Signed Bundle/APK"
