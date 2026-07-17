#!/usr/bin/env bash
# ============================================================
# setup-android.sh — Apply BackgroundGps native plugin to the Android project
# Supports both Java and Kotlin projects.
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

# ── 2. Find MainActivity automatically ─────────────────────────────────────
echo ""
echo "🔍 Searching for MainActivity (Java or Kotlin)..."

# Support both .kt and .java
MAIN_ACTIVITY="$(find "$ANDROID_DIR/app/src/main" \( -name "MainActivity.kt" -o -name "MainActivity.java" \) 2>/dev/null | head -1)"

if [[ -z "$MAIN_ACTIVITY" ]]; then
  echo ""
  echo "❌ MainActivity (.kt or .java) not found anywhere under:"
  echo "   $ANDROID_DIR/app/src/main"
  exit 1
fi

# Detect language
EXT="${MAIN_ACTIVITY##*.}"
IS_KOTLIN=false
if [[ "$EXT" == "kt" ]]; then
  IS_KOTLIN=true
fi

JAVA_PKG_DIR="$(dirname "$MAIN_ACTIVITY")"
echo "✅ MainActivity found at: $MAIN_ACTIVITY ($(if $IS_KOTLIN; then echo "Kotlin"; else echo "Java"; fi))"
echo "📁 Package dir: $JAVA_PKG_DIR"

# ── 3. Detect the actual package name from MainActivity ──────────────────────
# Match 'package ' and then everything until a semicolon or end of line
PACKAGE_NAME="$(grep -m1 '^package ' "$MAIN_ACTIVITY" | sed 's/package //' | sed 's/;//' | tr -d '[:space:]')"
echo "📦 Package name: $PACKAGE_NAME"

# ── 4. Copy source files into the same package dir ──────────────────────────
if $IS_KOTLIN; then
  cp "$SCRIPT_DIR/BackgroundGpsService.kt" "$JAVA_PKG_DIR/BackgroundGpsService.kt"
  cp "$SCRIPT_DIR/BackgroundGpsPlugin.kt"  "$JAVA_PKG_DIR/BackgroundGpsPlugin.kt"
  PLUGIN_FILES=("$JAVA_PKG_DIR/BackgroundGpsService.kt" "$JAVA_PKG_DIR/BackgroundGpsPlugin.kt")
  echo "✅ Kotlin source files copied."
else
  cp "$SCRIPT_DIR/BackgroundGpsService.java" "$JAVA_PKG_DIR/BackgroundGpsService.java"
  cp "$SCRIPT_DIR/BackgroundGpsPlugin.java"  "$JAVA_PKG_DIR/BackgroundGpsPlugin.java"
  PLUGIN_FILES=("$JAVA_PKG_DIR/BackgroundGpsService.java" "$JAVA_PKG_DIR/BackgroundGpsPlugin.java")
  echo "✅ Java source files copied."
fi

# Update package declarations in copied files
for FILE in "${PLUGIN_FILES[@]}"; do
  if [[ -n "$PACKAGE_NAME" ]]; then
    if $IS_KOTLIN; then
      sed -i "s|^package .*|package $PACKAGE_NAME|" "$FILE"
    else
      sed -i "s|^package .*|package $PACKAGE_NAME;|" "$FILE"
    fi
  fi
done
echo "✅ Package name updated in plugin files."

# ── 5. Register plugin in MainActivity ──────────────────────────────────────
if grep -q "BackgroundGpsPlugin" "$MAIN_ACTIVITY"; then
  echo "ℹ️  BackgroundGpsPlugin already registered in MainActivity."
else
  if $IS_KOTLIN; then
    # Kotlin Logic
    if grep -q "override fun onCreate" "$MAIN_ACTIVITY"; then
      sed -i "s|super\.onCreate(savedInstanceState)|registerPlugin(BackgroundGpsPlugin::class.java)\n        super.onCreate(savedInstanceState)|" "$MAIN_ACTIVITY"
      echo "✅ registerPlugin() inserted before super.onCreate() (Kotlin)"
    elif grep -q "class MainActivity" "$MAIN_ACTIVITY"; then
      sed -i "s|class MainActivity : BridgeActivity().*{|class MainActivity : BridgeActivity() {\n    override fun onCreate(savedInstanceState: android.os.Bundle?) {\n        registerPlugin(BackgroundGpsPlugin::class.java)\n        super.onCreate(savedInstanceState)\n    }|" "$MAIN_ACTIVITY"
      echo "✅ Full onCreate() override injected (Kotlin)"
    fi
  else
    # Java Logic
    # 1. Ensure imports
    if ! grep -q "import android.os.Bundle;" "$MAIN_ACTIVITY"; then
      # Insert after the package line
      sed -i "/^package /a \\\nimport android.os.Bundle;" "$MAIN_ACTIVITY"
      echo "✅ Added android.os.Bundle import"
    fi

    if grep -q "public void onCreate" "$MAIN_ACTIVITY"; then
      # Insert registerPlugin() BEFORE super.onCreate()
      sed -i "s|super\.onCreate(savedInstanceState);|registerPlugin(BackgroundGpsPlugin.class);\n        super.onCreate(savedInstanceState);|" "$MAIN_ACTIVITY"
      echo "✅ registerPlugin() inserted before super.onCreate() (Java)"
    elif grep -q "public class MainActivity" "$MAIN_ACTIVITY"; then
      # No onCreate yet — inject full override
      sed -i "s|public class MainActivity extends BridgeActivity.*{|public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        registerPlugin(BackgroundGpsPlugin.class);\n        super.onCreate(savedInstanceState);\n    }|" "$MAIN_ACTIVITY"
      echo "✅ Full onCreate() override injected (Java)"
    fi
  fi
fi

# ── 6. Patch AndroidManifest.xml ────────────────────────────────────────────
if [[ -f "$MANIFEST" ]]; then
  add_permission() {
    local perm="$1"
    if ! grep -q "$perm" "$MANIFEST"; then
      sed -i "s|<application|<uses-permission android:name=\"$perm\" />\n    <application|" "$MANIFEST"
      echo "   + $perm"
    fi
  }

  echo "📋 Checking permissions in AndroidManifest.xml..."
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
  fi
fi

# ── 7. Gradle dependencies ──────────────────────────────────────────────────
BUILD_GRADLE="$ANDROID_DIR/app/build.gradle"
if [[ -f "$BUILD_GRADLE" ]]; then
  if ! grep -q "play-services-location" "$BUILD_GRADLE"; then
    sed -i 's/dependencies {/dependencies {\n    implementation "com.google.android.gms:play-services-location:21.3.0"/' "$BUILD_GRADLE"
    echo "✅ play-services-location added to app/build.gradle"
  fi
  if ! grep -q "localbroadcastmanager" "$BUILD_GRADLE"; then
    sed -i 's/dependencies {/dependencies {\n    implementation "androidx.localbroadcastmanager:localbroadcastmanager:1.1.0"/' "$BUILD_GRADLE"
    echo "✅ localbroadcastmanager added to app/build.gradle"
  fi
fi


# ── 8. Copy app icon assets ──────────────────────────────────────────────────
ICONS_SRC="$SCRIPT_DIR/../android-res"
RES_DIR="$ANDROID_DIR/app/src/main/res"

if [[ -d "$ICONS_SRC" ]]; then
  echo ""
  echo "🎨 Copying icon assets to Android project..."
  for dir in mipmap-mdpi mipmap-hdpi mipmap-xhdpi mipmap-xxhdpi mipmap-xxxhdpi \
              mipmap-anydpi-v26 drawable-mdpi drawable-hdpi drawable-xhdpi \
              drawable-xxhdpi drawable-xxxhdpi values; do
    if [[ -d "$ICONS_SRC/$dir" ]]; then
      mkdir -p "$RES_DIR/$dir"
      cp -f "$ICONS_SRC/$dir/"* "$RES_DIR/$dir/"
      echo "   ✅ $dir"
    fi
  done
  echo "✅ Icon assets applied."
else
  echo "⚠️  Icon assets not found at $ICONS_SRC — skipping icon copy."
fi

echo ""
echo "🎉 Android setup complete for $(if $IS_KOTLIN; then echo "Kotlin"; else echo "Java"; fi) project!"
