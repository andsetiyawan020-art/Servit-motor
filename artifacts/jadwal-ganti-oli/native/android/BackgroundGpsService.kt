package com.jadwalgantiol.app

import android.app.*
import android.content.Intent
import android.location.Location
import android.os.*
import androidx.core.app.NotificationCompat
import androidx.localbroadcastmanager.content.LocalBroadcastManager
import com.google.android.gms.location.*
import kotlin.math.*

/**
 * BackgroundGpsService — Android Foreground Service for continuous GPS tracking.
 *
 * Lifecycle:
 *   startForegroundService(intent with ACTION_START) → GPS starts
 *   startService(intent with ACTION_STOP)            → GPS stops, service self-destroys
 *   Service is START_STICKY — restarted by OS if killed
 *
 * Filtering (mirrors BackgroundGps.ts):
 *   1. accuracy > 20 m   → ignored
 *   2. calc speed > 180 km/h → GPS jump, ignored (last position not updated)
 *   3. effective speed < 5 km/h → stopped (no distance added)
 *
 * Each valid movement tick broadcasts ACTION_LOCATION_UPDATE via LocalBroadcastManager.
 * The Capacitor plugin (BackgroundGpsPlugin.kt) listens and forwards to JS.
 */
class BackgroundGpsService : Service() {

    companion object {
        const val ACTION_START              = "com.jadwalgantiol.START_GPS"
        const val ACTION_STOP               = "com.jadwalgantiol.STOP_GPS"
        const val ACTION_UPDATE_NOTIFICATION = "com.jadwalgantiol.UPDATE_NOTIFICATION"
        const val ACTION_LOCATION_UPDATE    = "com.jadwalgantiol.LOCATION_UPDATE"

        const val EXTRA_TITLE   = "notif_title"
        const val EXTRA_TEXT    = "notif_text"
        const val EXTRA_STATUS  = "status"
        const val EXTRA_LAT     = "lat"
        const val EXTRA_LNG     = "lng"
        const val EXTRA_ACCURACY = "accuracy"
        const val EXTRA_SPEED   = "speed"
        const val EXTRA_DIST_ADDED = "distAdded"
        const val EXTRA_SESSION = "sessionDistance"

        const val NOTIFICATION_ID = 1001
        const val CHANNEL_ID = "jgo_gps_tracking"

        // Filters
        const val MAX_ACCURACY_M  = 20f
        const val MIN_SPEED_KMH   = 5f
        const val MAX_SPEED_KMH   = 180f
        const val EARTH_RADIUS_KM = 6371.0
    }

    private lateinit var fusedLocationClient: FusedLocationProviderClient
    private lateinit var locationCallback: LocationCallback
    private lateinit var notificationManager: NotificationManager

    // Tracking state
    private var lastLat = 0.0
    private var lastLng = 0.0
    private var lastTime = 0L
    private var sessionDistance = 0.0  // km

    // Current notification content (updated by JS via ACTION_UPDATE_NOTIFICATION)
    private var notifTitle = "Jadwal Ganti Oli sedang melacak perjalanan"
    private var notifText  = "Menunggu sinyal GPS..."

    // ── Lifecycle ──────────────────────────────────────────────────────────────

    override fun onCreate() {
        super.onCreate()
        fusedLocationClient = LocationServices.getFusedLocationProviderClient(this)
        notificationManager = getSystemService(NotificationManager::class.java)
        createNotificationChannel()

        locationCallback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                result.locations.forEach { processLocation(it) }
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> startTracking()
            ACTION_STOP  -> { stopTracking(); stopSelf() }
            ACTION_UPDATE_NOTIFICATION -> {
                notifTitle = intent.getStringExtra(EXTRA_TITLE) ?: notifTitle
                notifText  = intent.getStringExtra(EXTRA_TEXT)  ?: notifText
                notificationManager.notify(NOTIFICATION_ID, buildNotification(notifTitle, notifText))
            }
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        stopTracking()
        super.onDestroy()
    }

    // ── Tracking ───────────────────────────────────────────────────────────────

    private fun startTracking() {
        startForeground(NOTIFICATION_ID, buildNotification(notifTitle, notifText))

        val request = LocationRequest.Builder(
            Priority.PRIORITY_HIGH_ACCURACY,
            3_000L  // interval: 3 seconds
        )
            .setMinUpdateIntervalMillis(2_000L)
            .setMinUpdateDistanceMeters(5f)
            .build()

        try {
            fusedLocationClient.requestLocationUpdates(
                request, locationCallback, Looper.getMainLooper()
            )
        } catch (e: SecurityException) {
            broadcast("error", 0.0, 0.0, 0f, 0f, 0f)
            stopSelf()
        }
    }

    private fun stopTracking() {
        try {
            fusedLocationClient.removeLocationUpdates(locationCallback)
        } catch (_: Exception) {}

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }

        // Reset state for next session
        lastLat = 0.0; lastLng = 0.0; lastTime = 0L; sessionDistance = 0.0
    }

    // ── Position handler ───────────────────────────────────────────────────────

    private fun processLocation(loc: Location) {
        val lat      = loc.latitude
        val lng      = loc.longitude
        val accuracy = loc.accuracy
        val rawSpeedMs = if (loc.hasSpeed()) loc.speed else -1f
        val timestamp  = loc.time

        // Filter 1: accuracy
        if (accuracy > MAX_ACCURACY_M) {
            broadcast("accuracy_ignored", lat, lng, accuracy, 0f, 0f)
            return
        }

        // First valid fix
        if (lastTime == 0L) {
            lastLat = lat; lastLng = lng; lastTime = timestamp
            broadcast("waiting", lat, lng, accuracy, 0f, 0f)
            return
        }

        val distKm       = haversine(lastLat, lastLng, lat, lng)
        val timeDeltaH   = (timestamp - lastTime) / 3_600_000.0
        val calcSpeedKmh = if (timeDeltaH > 0) (distKm / timeDeltaH).toFloat() else 0f
        val effectiveSpeed = if (rawSpeedMs >= 0f) rawSpeedMs * 3.6f else calcSpeedKmh

        // Filter 2: GPS jump
        if (calcSpeedKmh > MAX_SPEED_KMH) {
            broadcast("jump_ignored", lat, lng, accuracy, calcSpeedKmh, 0f)
            return  // do NOT update lastLat/Lng/Time
        }

        // Accept this position
        lastLat = lat; lastLng = lng; lastTime = timestamp

        // Filter 3: stopped
        if (effectiveSpeed < MIN_SPEED_KMH) {
            broadcast("stopped", lat, lng, accuracy, effectiveSpeed, 0f)
            return
        }

        // Valid movement
        sessionDistance += distKm
        broadcast("moving", lat, lng, accuracy, effectiveSpeed, distKm.toFloat())

        // Auto-update notification with current speed + session distance
        val updatedText = "%.0f km/jam  •  %.2f km sesi ini".format(effectiveSpeed, sessionDistance)
        notifText = updatedText
        notificationManager.notify(NOTIFICATION_ID, buildNotification(notifTitle, notifText))
    }

    // ── Broadcast helper ───────────────────────────────────────────────────────

    private fun broadcast(
        status: String, lat: Double, lng: Double,
        accuracy: Float, speed: Float, distAdded: Float
    ) {
        val intent = Intent(ACTION_LOCATION_UPDATE).apply {
            putExtra(EXTRA_STATUS,    status)
            putExtra(EXTRA_LAT,       lat)
            putExtra(EXTRA_LNG,       lng)
            putExtra(EXTRA_ACCURACY,  accuracy)
            putExtra(EXTRA_SPEED,     speed)
            putExtra(EXTRA_DIST_ADDED, distAdded)
            putExtra(EXTRA_SESSION,   sessionDistance.toFloat())
        }
        LocalBroadcastManager.getInstance(this).sendBroadcast(intent)
    }

    // ── Notification ───────────────────────────────────────────────────────────

    private fun buildNotification(title: String, text: String): Notification {
        val pendingIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = PendingIntent.getService(
            this, 1,
            Intent(this, BackgroundGpsService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(android.R.drawable.ic_media_pause, "Hentikan", stopIntent)
            .build()
    }

    private fun createNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            "GPS Tracking",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Notifikasi tracking GPS aktif — Jadwal Ganti Oli"
            setShowBadge(false)
            enableVibration(false)
        }
        notificationManager.createNotificationChannel(channel)
    }

    // ── Haversine ──────────────────────────────────────────────────────────────

    private fun haversine(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2).pow(2) +
                cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2).pow(2)
        return EARTH_RADIUS_KM * 2 * atan2(sqrt(a), sqrt(1 - a))
    }
}
