package com.jadwalgantiol.app

import android.content.*
import android.os.Build
import androidx.localbroadcastmanager.content.LocalBroadcastManager
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * BackgroundGpsPlugin — Capacitor bridge for BackgroundGpsService.
 *
 * Registers as the "BackgroundGps" plugin so that TypeScript can call:
 *   BackgroundGps.startTracking()
 *   BackgroundGps.stopTracking()
 *   BackgroundGps.isTracking()
 *   BackgroundGps.updateNotification({ title, text })
 *   BackgroundGps.addListener('locationUpdate', cb)
 *
 * How it works:
 *   JS → PluginMethod → starts/stops BackgroundGpsService (Foreground Service)
 *   Service → LocalBroadcast → BackgroundGpsPlugin.broadcastReceiver
 *   broadcastReceiver → notifyListeners('locationUpdate', data) → JS callback
 */
@CapacitorPlugin(name = "BackgroundGps")
class BackgroundGpsPlugin : Plugin() {

    private val broadcastReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != BackgroundGpsService.ACTION_LOCATION_UPDATE) return

            val data = JSObject().apply {
                put("status",          intent.getStringExtra(BackgroundGpsService.EXTRA_STATUS) ?: "unknown")
                put("lat",             intent.getDoubleExtra(BackgroundGpsService.EXTRA_LAT, 0.0))
                put("lng",             intent.getDoubleExtra(BackgroundGpsService.EXTRA_LNG, 0.0))
                put("accuracy",        intent.getFloatExtra(BackgroundGpsService.EXTRA_ACCURACY, 0f))
                put("speed",           intent.getFloatExtra(BackgroundGpsService.EXTRA_SPEED, 0f))
                put("distAdded",       intent.getFloatExtra(BackgroundGpsService.EXTRA_DIST_ADDED, 0f))
                put("sessionDistance", intent.getFloatExtra(BackgroundGpsService.EXTRA_SESSION, 0f))
            }
            notifyListeners("locationUpdate", data)
        }
    }

    // ── Lifecycle ──────────────────────────────────────────────────────────────

    override fun load() {
        LocalBroadcastManager.getInstance(context)
            .registerReceiver(
                broadcastReceiver,
                IntentFilter(BackgroundGpsService.ACTION_LOCATION_UPDATE)
            )
    }

    override fun handleOnDestroy() {
        LocalBroadcastManager.getInstance(context).unregisterReceiver(broadcastReceiver)
    }

    // ── Plugin methods ─────────────────────────────────────────────────────────

    @PluginMethod
    fun startTracking(call: PluginCall) {
        val intent = Intent(context, BackgroundGpsService::class.java).apply {
            action = BackgroundGpsService.ACTION_START
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(intent)
        } else {
            context.startService(intent)
        }
        call.resolve()
    }

    @PluginMethod
    fun stopTracking(call: PluginCall) {
        val intent = Intent(context, BackgroundGpsService::class.java).apply {
            action = BackgroundGpsService.ACTION_STOP
        }
        context.startService(intent)
        call.resolve()
    }

    @PluginMethod
    fun isTracking(call: PluginCall) {
        @Suppress("DEPRECATION")
        val activityManager = context.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
        val running = activityManager.getRunningServices(Int.MAX_VALUE)
            .any { it.service.className == BackgroundGpsService::class.java.name }
        call.resolve(JSObject().put("tracking", running))
    }

    @PluginMethod
    fun updateNotification(call: PluginCall) {
        val title = call.getString("title") ?: return
        val text  = call.getString("text")  ?: return
        val intent = Intent(context, BackgroundGpsService::class.java).apply {
            action = BackgroundGpsService.ACTION_UPDATE_NOTIFICATION
            putExtra(BackgroundGpsService.EXTRA_TITLE, title)
            putExtra(BackgroundGpsService.EXTRA_TEXT, text)
        }
        context.startService(intent)
        call.resolve()
    }
}
