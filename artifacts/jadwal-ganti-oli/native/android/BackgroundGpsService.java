package com.jadwalgantiol.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.location.Location;
import android.os.Build;
import android.os.IBinder;
import android.os.Looper;

import androidx.core.app.NotificationCompat;
import androidx.localbroadcastmanager.content.LocalBroadcastManager;

import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationCallback;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationResult;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;

public class BackgroundGpsService extends Service {

    public static final String ACTION_START = "com.jadwalgantiol.START_GPS";
    public static final String ACTION_STOP = "com.jadwalgantiol.STOP_GPS";
    public static final String ACTION_UPDATE_NOTIFICATION = "com.jadwalgantiol.UPDATE_NOTIFICATION";
    public static final String ACTION_LOCATION_UPDATE = "com.jadwalgantiol.LOCATION_UPDATE";

    public static final String EXTRA_TITLE = "notif_title";
    public static final String EXTRA_TEXT = "notif_text";
    public static final String EXTRA_STATUS = "status";
    public static final String EXTRA_LAT = "lat";
    public static final String EXTRA_LNG = "lng";
    public static final String EXTRA_ACCURACY = "accuracy";
    public static final String EXTRA_SPEED = "speed";
    public static final String EXTRA_DIST_ADDED = "distAdded";
    public static final String EXTRA_SESSION = "sessionDistance";

    public static final int NOTIFICATION_ID = 1001;
    public static final String CHANNEL_ID = "jgo_gps_tracking";

    // Filters
    public static final float MAX_ACCURACY_M = 20f;
    public static final float MIN_SPEED_KMH = 5f;
    public static final float MAX_SPEED_KMH = 180f;
    public static final double EARTH_RADIUS_KM = 6371.0;

    private FusedLocationProviderClient fusedLocationClient;
    private LocationCallback locationCallback;
    private NotificationManager notificationManager;

    // Tracking state
    private double lastLat = 0.0;
    private double lastLng = 0.0;
    private long lastTime = 0L;
    private double sessionDistance = 0.0; // km

    // Current notification content
    private String notifTitle = "Jadwal Service sedang melacak perjalanan";
    private String notifText = "Menunggu sinyal GPS...";

    @Override
    public void onCreate() {
        super.onCreate();
        fusedLocationClient = LocationServices.getFusedLocationProviderClient(this);
        notificationManager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        createNotificationChannel();

        locationCallback = new LocationCallback() {
            @Override
            public void onLocationResult(LocationResult result) {
                if (result == null) return;
                for (Location location : result.getLocations()) {
                    processLocation(location);
                }
            }
        };
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            String action = intent.getAction();
            if (ACTION_START.equals(action)) {
                startTracking();
            } else if (ACTION_STOP.equals(action)) {
                stopTracking();
                stopSelf();
            } else if (ACTION_UPDATE_NOTIFICATION.equals(action)) {
                notifTitle = intent.getStringExtra(EXTRA_TITLE) != null ? intent.getStringExtra(EXTRA_TITLE) : notifTitle;
                notifText = intent.getStringExtra(EXTRA_TEXT) != null ? intent.getStringExtra(EXTRA_TEXT) : notifText;
                notificationManager.notify(NOTIFICATION_ID, buildNotification(notifTitle, notifText));
            }
        }
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        stopTracking();
        super.onDestroy();
    }

    private void startTracking() {
        startForeground(NOTIFICATION_ID, buildNotification(notifTitle, notifText));

        LocationRequest request = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 3000L)
                .setMinUpdateIntervalMillis(2000L)
                .setMinUpdateDistanceMeters(5f)
                .build();

        try {
            fusedLocationClient.requestLocationUpdates(request, locationCallback, Looper.getMainLooper());
        } catch (SecurityException e) {
            broadcast("error", 0.0, 0.0, 0f, 0f, 0f);
            stopSelf();
        }
    }

    private void stopTracking() {
        try {
            fusedLocationClient.removeLocationUpdates(locationCallback);
        } catch (Exception ignored) {}

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }

        // Reset state
        lastLat = 0.0;
        lastLng = 0.0;
        lastTime = 0L;
        sessionDistance = 0.0;
    }

    private void processLocation(Location loc) {
        double lat = loc.getLatitude();
        double lng = loc.getLongitude();
        float accuracy = loc.getAccuracy();
        float rawSpeedMs = loc.hasSpeed() ? loc.getSpeed() : -1f;
        long timestamp = loc.getTime();

        if (accuracy > MAX_ACCURACY_M) {
            broadcast("accuracy_ignored", lat, lng, accuracy, 0f, 0f);
            return;
        }

        if (lastTime == 0L) {
            lastLat = lat;
            lastLng = lng;
            lastTime = timestamp;
            broadcast("waiting", lat, lng, accuracy, 0f, 0f);
            return;
        }

        double distKm = haversine(lastLat, lastLng, lat, lng);
        double timeDeltaH = (timestamp - lastTime) / 3600000.0;
        float calcSpeedKmh = timeDeltaH > 0 ? (float) (distKm / timeDeltaH) : 0f;
        float effectiveSpeed = rawSpeedMs >= 0f ? rawSpeedMs * 3.6f : calcSpeedKmh;

        if (calcSpeedKmh > MAX_SPEED_KMH) {
            broadcast("jump_ignored", lat, lng, accuracy, calcSpeedKmh, 0f);
            return;
        }

        lastLat = lat;
        lastLng = lng;
        lastTime = timestamp;

        if (effectiveSpeed < MIN_SPEED_KMH) {
            broadcast("stopped", lat, lng, accuracy, effectiveSpeed, 0f);
            return;
        }

        sessionDistance += distKm;
        broadcast("moving", lat, lng, accuracy, effectiveSpeed, (float) distKm);

        String updatedText = String.format("%.0f km/jam  •  %.2f km sesi ini", effectiveSpeed, sessionDistance);
        notifText = updatedText;
        notificationManager.notify(NOTIFICATION_ID, buildNotification(notifTitle, notifText));
    }

    private void broadcast(String status, double lat, double lng, float accuracy, float speed, float distAdded) {
        Intent intent = new Intent(ACTION_LOCATION_UPDATE);
        intent.putExtra(EXTRA_STATUS, status);
        intent.putExtra(EXTRA_LAT, lat);
        intent.putExtra(EXTRA_LNG, lng);
        intent.putExtra(EXTRA_ACCURACY, accuracy);
        intent.putExtra(EXTRA_SPEED, speed);
        intent.putExtra(EXTRA_DIST_ADDED, distAdded);
        intent.putExtra(EXTRA_SESSION, (float) sessionDistance);
        LocalBroadcastManager.getInstance(this).sendBroadcast(intent);
    }

    private Notification buildNotification(String title, String text) {
        Intent intent = new Intent(this, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Intent stopIntentAction = new Intent(this, BackgroundGpsService.class);
        stopIntentAction.setAction(ACTION_STOP);
        PendingIntent stopIntent = PendingIntent.getService(this, 1, stopIntentAction,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(title)
                .setContentText(text)
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .setSilent(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .addAction(android.R.drawable.ic_media_pause, "Hentikan", stopIntent)
                .build();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "GPS Tracking", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Notifikasi tracking GPS aktif — Jadwal Service");
            channel.setShowBadge(false);
            channel.enableVibration(false);
            notificationManager.createNotificationChannel(channel);
        }
    }

    private double haversine(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.pow(Math.sin(dLat / 2), 2) +
                Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.pow(Math.sin(dLon / 2), 2);
        return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
