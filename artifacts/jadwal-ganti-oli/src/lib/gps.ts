import { Capacitor } from '@capacitor/core';
import { Geolocation, PermissionStatus } from '@capacitor/geolocation';
import { storage } from './storage';
import { calculateDistance } from './utils';

let watchId: string | null = null; // Capacitor returns string IDs
let webWatchId: number | null = null; // browser returns number IDs
let lastPosition: { lat: number; lng: number } | null = null;
let accumulatedDistance = 0; // km
let activeVehicleId: string | null = null;
let saveIntervalId: ReturnType<typeof setInterval> | null = null;
let onUpdateCallback: ((distance: number, totalOdo: number) => void) | null = null;

export type LocationPermissionState =
  | 'undetermined'   // not yet asked
  | 'denied'         // blocked
  | 'foreground'     // "While using the app"
  | 'background';    // "Allow all the time"

export type PermissionRequestResult =
  | { status: 'granted_foreground' }
  | { status: 'granted_background' }
  | { status: 'denied' }
  | { status: 'needs_settings' }; // Android 11+ — must open Settings manually

const isNative = () => Capacitor.isNativePlatform();

/**
 * Check current location permission level.
 * On web: only 'undetermined' | 'foreground' | 'denied' (no background concept).
 * On Android: can be 'background' if ACCESS_BACKGROUND_LOCATION granted.
 */
export async function checkLocationPermission(): Promise<LocationPermissionState> {
  if (isNative()) {
    try {
      const status: PermissionStatus = await Geolocation.checkPermissions();
      if (status.location === 'denied') return 'denied';
      // Capacitor 5+ exposes 'granted' for foreground and a separate check for background
      // We detect background by querying the Android-level coarseLocation + location
      // If location === 'granted' on Android, it means at minimum "while using app".
      // We can't distinguish background vs foreground from Capacitor API alone on all versions,
      // so we store whether user has confirmed background in localStorage.
      if (status.location === 'granted') {
        const hasBackground = localStorage.getItem('gps_background_permission') === 'true';
        return hasBackground ? 'background' : 'foreground';
      }
      return 'undetermined';
    } catch {
      return 'undetermined';
    }
  } else {
    // Web — use Permissions API
    if (!navigator.permissions) {
      return navigator.geolocation ? 'undetermined' : 'denied';
    }
    try {
      const result = await navigator.permissions.query({ name: 'geolocation' });
      if (result.state === 'granted') return 'foreground';
      if (result.state === 'denied') return 'denied';
      return 'undetermined';
    } catch {
      return 'undetermined';
    }
  }
}

/**
 * Request location permission.
 * On Android: first requests foreground, then prompts user to enable background in Settings.
 * On web: triggers browser dialog.
 */
export async function requestLocationPermission(): Promise<PermissionRequestResult> {
  if (isNative()) {
    try {
      const status = await Geolocation.requestPermissions({ permissions: ['location'] });

      if (status.location === 'denied') {
        return { status: 'denied' };
      }

      if (status.location === 'granted') {
        // Foreground granted — background requires user to go to Settings on Android 11+
        // We signal the caller to show the "open settings" guidance UI
        return { status: 'needs_settings' };
      }

      return { status: 'denied' };
    } catch (e) {
      console.error('Permission request error:', e);
      return { status: 'denied' };
    }
  } else {
    // Web — trigger the browser's native geolocation prompt
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        () => resolve({ status: 'granted_foreground' }),
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            resolve({ status: 'denied' });
          } else {
            resolve({ status: 'granted_foreground' });
          }
        },
        { timeout: 10000 }
      );
    });
  }
}

/**
 * Open app settings so the user can change location to "Allow all the time".
 * Only works on native (Android/iOS).
 */
export async function openAppSettings(): Promise<void> {
  if (isNative()) {
    // On Android/iOS with Capacitor, opening app-settings: navigates to
    // the system Settings page for this app, where users can change location
    // permission to "Allow all the time".
    try {
      window.open('app-settings:', '_system');
    } catch {
      // ignore
    }
  }
}

/**
 * Mark background permission as confirmed (called after user comes back from Settings).
 */
export function markBackgroundPermissionGranted() {
  localStorage.setItem('gps_background_permission', 'true');
}

// ─── Tracking ────────────────────────────────────────────────────────────────

const persistDistance = () => {
  if (!activeVehicleId || accumulatedDistance <= 0) return;

  const vehicles = storage.getVehicles();
  const idx = vehicles.findIndex((v) => v.id === activeVehicleId);
  if (idx === -1) return;

  const v = vehicles[idx];
  v.currentOdometer += accumulatedDistance;

  const today = new Date().toISOString().split('T')[0];
  const trips = storage.getTrips();
  const tripIdx = trips.findIndex(
    (t) => t.vehicleId === activeVehicleId && t.date === today
  );

  if (tripIdx >= 0) {
    trips[tripIdx].endOdometer = v.currentOdometer;
    trips[tripIdx].distance += accumulatedDistance;
  } else {
    trips.push({
      id: crypto.randomUUID(),
      vehicleId: activeVehicleId,
      date: today,
      startOdometer: v.currentOdometer - accumulatedDistance,
      endOdometer: v.currentOdometer,
      distance: accumulatedDistance,
      startTime: new Date().toISOString(),
    });
  }

  storage.setVehicles(vehicles);
  storage.setTrips(trips);
  accumulatedDistance = 0;
};

const handleNewPosition = (lat: number, lng: number, accuracy: number) => {
  if (lastPosition) {
    const dist = calculateDistance(lastPosition.lat, lastPosition.lng, lat, lng);
    if (accuracy < 50 && dist > 0.01 && dist < 1.0) {
      accumulatedDistance += dist;
      if (onUpdateCallback) {
        const vehicles = storage.getVehicles();
        const v = vehicles.find((v) => v.id === activeVehicleId);
        if (v) onUpdateCallback(dist, v.currentOdometer + accumulatedDistance);
      }
    }
  }
  lastPosition = { lat, lng };
};

export const gps = {
  startTracking: async (
    vehicleId: string,
    onUpdate?: (distance: number, totalOdo: number) => void
  ): Promise<boolean> => {
    if (watchId !== null || webWatchId !== null) return true; // already tracking

    activeVehicleId = vehicleId;
    onUpdateCallback = onUpdate || null;

    if (isNative()) {
      try {
        watchId = await Geolocation.watchPosition(
          { enableHighAccuracy: true, timeout: 10000 },
          (pos, err) => {
            if (err || !pos) return;
            handleNewPosition(
              pos.coords.latitude,
              pos.coords.longitude,
              pos.coords.accuracy
            );
          }
        );
      } catch (e) {
        console.error('GPS watch error:', e);
        return false;
      }
    } else {
      if (!navigator.geolocation) return false;
      webWatchId = navigator.geolocation.watchPosition(
        (pos) =>
          handleNewPosition(
            pos.coords.latitude,
            pos.coords.longitude,
            pos.coords.accuracy
          ),
        (err) => console.error('GPS error:', err),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 }
      );
    }

    saveIntervalId = setInterval(persistDistance, 30000);
    return true;
  },

  stopTracking: () => {
    if (isNative()) {
      if (watchId !== null) {
        Geolocation.clearWatch({ id: watchId });
        watchId = null;
      }
    } else {
      if (webWatchId !== null) {
        navigator.geolocation.clearWatch(webWatchId);
        webWatchId = null;
      }
    }
    if (saveIntervalId !== null) {
      clearInterval(saveIntervalId);
      saveIntervalId = null;
    }
    persistDistance();
    lastPosition = null;
    activeVehicleId = null;
    onUpdateCallback = null;
  },

  isTracking: () => watchId !== null || webWatchId !== null,
};
