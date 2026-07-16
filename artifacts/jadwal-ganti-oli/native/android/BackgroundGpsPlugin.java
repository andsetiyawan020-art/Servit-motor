package com.jadwalgantiol.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import androidx.localbroadcastmanager.content.LocalBroadcastManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BackgroundGps")
public class BackgroundGpsPlugin extends Plugin {

    private final BroadcastReceiver broadcastReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null || !BackgroundGpsService.ACTION_LOCATION_UPDATE.equals(intent.getAction())) {
                return;
            }

            JSObject data = new JSObject();
            data.put("status", intent.getStringExtra(BackgroundGpsService.EXTRA_STATUS));
            data.put("lat", intent.getDoubleExtra(BackgroundGpsService.EXTRA_LAT, 0.0));
            data.put("lng", intent.getDoubleExtra(BackgroundGpsService.EXTRA_LNG, 0.0));
            data.put("accuracy", intent.getFloatExtra(BackgroundGpsService.EXTRA_ACCURACY, 0f));
            data.put("speed", intent.getFloatExtra(BackgroundGpsService.EXTRA_SPEED, 0f));
            data.put("distAdded", intent.getFloatExtra(BackgroundGpsService.EXTRA_DIST_ADDED, 0f));
            data.put("sessionDistance", intent.getFloatExtra(BackgroundGpsService.EXTRA_SESSION, 0f));
            
            notifyListeners("locationUpdate", data);
        }
    };

    @Override
    public void load() {
        LocalBroadcastManager.getInstance(getContext())
            .registerReceiver(
                broadcastReceiver,
                new IntentFilter(BackgroundGpsService.ACTION_LOCATION_UPDATE)
            );
    }

    @Override
    protected void handleOnDestroy() {
        LocalBroadcastManager.getInstance(getContext()).unregisterReceiver(broadcastReceiver);
    }

    @PluginMethod
    public void startTracking(PluginCall call) {
        Intent intent = new Intent(getContext(), BackgroundGpsService.class);
        intent.setAction(BackgroundGpsService.ACTION_START);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getContext().startForegroundService(intent);
        } else {
            getContext().startService(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void stopTracking(PluginCall call) {
        Intent intent = new Intent(getContext(), BackgroundGpsService.class);
        intent.setAction(BackgroundGpsService.ACTION_STOP);
        getContext().startService(intent);
        call.resolve();
    }

    @PluginMethod
    public void isTracking(PluginCall call) {
        android.app.ActivityManager activityManager = (android.app.ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        boolean running = false;
        for (android.app.ActivityManager.RunningServiceInfo service : activityManager.getRunningServices(Integer.MAX_VALUE)) {
            if (BackgroundGpsService.class.getName().equals(service.service.getClassName())) {
                running = true;
                break;
            }
        }
        JSObject ret = new JSObject();
        ret.put("tracking", running);
        call.resolve(ret);
    }

    @PluginMethod
    public void updateNotification(PluginCall call) {
        String title = call.getString("title");
        String text = call.getString("text");
        if (title == null || text == null) {
            call.reject("Title and text are required");
            return;
        }
        Intent intent = new Intent(getContext(), BackgroundGpsService.class);
        intent.setAction(BackgroundGpsService.ACTION_UPDATE_NOTIFICATION);
        intent.putExtra(BackgroundGpsService.EXTRA_TITLE, title);
        intent.putExtra(BackgroundGpsService.EXTRA_TEXT, text);
        getContext().startService(intent);
        call.resolve();
    }
}
