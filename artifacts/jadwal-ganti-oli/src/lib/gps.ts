/**
 * gps.ts — Coordinator layer between the BackgroundGps plugin and localStorage.
 *
 * Responsibilities:
 *  - Start / stop the BackgroundGps plugin (web or native)
 *  - Listen for BGGpsUpdate events
 *  - Persist distance deltas to vehicle odometer + today's trip record
 *  - Forward live update info to the UI via the onUpdate callback
 *
 * Filtering (accuracy, speed, jump detection) is done inside the plugin itself
 * (BackgroundGpsWeb for web, BackgroundGpsService.kt for Android native).
 */

import { Capacitor } from '@capacitor/core';
import { Geolocation, PermissionStatus } from '@capacitor/geolocation';
import { PluginListenerHandle } from '@capacitor/core';
import BackgroundGps, { BGGpsUpdate, BGGpsStatus } from './plugins/BackgroundGps';
import { storage } from './storage';

// ─── Permission types (unchanged) ─────────────────────────────────────────────

export type LocationPermissionState =
  | 'undetermined'
  | 'denied'
  | 'foreground'
  | 'background';

export type PermissionRequestResult =
  | { status: 'granted_foreground' }
  | { status: 'granted_background' }
  | { status: 'denied' }
  | { status: 'needs_settings' };

// ─── Tracking status / update info (re-exported for consumers) ────────────────

export type GPSTrackingStatus = 'inactive' | 'waiting' | 'stopped' | 'moving';

export type GPSUpdateInfo = {
  lat: number;
  lng: number;
  accuracy: number;
  speed: number;
  distanceAdded: number;
  sessionDistance: number;
  todayDistance: number;
  totalOdo: number;
  status: GPSTrackingStatus | 'accuracy_ignored' | 'jump_ignored';
};

// ─── Module state ─────────────────────────────────────────────────────────────

let listenerHandle: PluginListenerHandle | null = null;
let activeVehicleId: string | null = null;
let sessionDistance = 0;
let onUpdateCallback: ((info: GPSUpdateInfo) => void) | null = null;

/** Timer for the 10-second moving→stopped debounce. Only one ever runs. */
let stopDebounceTimer: ReturnType<typeof setTimeout> | null = null;

const clearStopTimer = () => {
  if (stopDebounceTimer !== null) {
    clearTimeout(stopDebounceTimer);
    stopDebounceTimer = null;
  }
};

const isNative = () => Capacitor.isNativePlatform();

// ─── Persistence helpers ──────────────────────────────────────────────────────

const persistDelta = (deltaKm: number): number => {
  if (!activeVehicleId || deltaKm <= 0) return 0;
  const vehicles = storage.getVehicles();
  const idx = vehicles.findIndex(v => v.id === activeVehicleId);
  if (idx === -1) return 0;

  vehicles[idx].currentOdometer += deltaKm;
  const newOdo = vehicles[idx].currentOdometer;

  const today = new Date().toISOString().split('T')[0];
  const trips = storage.getTrips();
  const tripIdx = trips.findIndex(t => t.vehicleId === activeVehicleId && t.date === today);

  if (tripIdx >= 0) {
    trips[tripIdx].endOdometer = newOdo;
    trips[tripIdx].distance += deltaKm;
  } else {
    trips.push({
      id: crypto.randomUUID(),
      vehicleId: activeVehicleId,
      date: today,
      startOdometer: newOdo - deltaKm,
      endOdometer: newOdo,
      distance: deltaKm,
      startTime: new Date().toISOString(),
    });
  }

  storage.setVehicles(vehicles);
  storage.setTrips(trips);
  return newOdo;
};

const getTodayDistance = (): number => {
  if (!activeVehicleId) return 0;
  const today = new Date().toISOString().split('T')[0];
  return storage.getTrips().find(
    t => t.vehicleId === activeVehicleId && t.date === today
  )?.distance ?? 0;
};

// ─── GPS update handler ───────────────────────────────────────────────────────

const emitUpdate = (info: GPSUpdateInfo) => {
  // Update notification on native (skip accuracy_ignored and the debounce-period stopped)
  if (isNative() && info.status !== 'accuracy_ignored') {
    BackgroundGps.updateNotification({
      title: 'Jadwal Service sedang melacak perjalanan',
      text: info.status === 'moving'
        ? `${info.speed.toFixed(0)} km/jam • ${info.todayDistance.toFixed(1)} km hari ini`
        : info.status === 'stopped'
        ? `Berhenti • ${info.todayDistance.toFixed(1)} km hari ini`
        : 'Menunggu sinyal GPS...',
    }).catch(() => {/* native may not be ready */});
  }
  onUpdateCallback?.(info);
};

const handleBGUpdate = (update: BGGpsUpdate) => {
  sessionDistance = update.sessionDistance;

  let totalOdo = 0;
  if (update.distAdded > 0) {
    totalOdo = persistDelta(update.distAdded);
  } else {
    const v = storage.getVehicles().find(v => v.id === activeVehicleId);
    totalOdo = v?.currentOdometer ?? 0;
  }

  // ── Moving → stopped debounce ────────────────────────────────────────────
  // Rule: only flip to 'stopped' after speed stays ≤ 5 km/h for 10 s.
  // Rule: flip back to 'moving' immediately when speed > 5 km/h.

  if (update.status === 'moving') {
    // Speed back above threshold — cancel any pending stop timer immediately.
    clearStopTimer();

    emitUpdate({
      lat: update.lat, lng: update.lng, accuracy: update.accuracy,
      speed: update.speed, distanceAdded: update.distAdded,
      sessionDistance: update.sessionDistance,
      todayDistance: getTodayDistance(), totalOdo,
      status: 'moving',
    });
    return;
  }

  if (update.status === 'stopped') {
    if (stopDebounceTimer === null) {
      // First stopped tick — capture snapshot for the deferred emit.
      const snap = { lat: update.lat, lng: update.lng, accuracy: update.accuracy, speed: update.speed };

      stopDebounceTimer = setTimeout(() => {
        stopDebounceTimer = null;
        const v = storage.getVehicles().find(v => v.id === activeVehicleId);
        emitUpdate({
          ...snap,
          distanceAdded: 0,
          sessionDistance,
          todayDistance: getTodayDistance(),
          totalOdo: v?.currentOdometer ?? 0,
          status: 'stopped',
        });
      }, 10_000);
    }
    // While the timer is running, keep forwarding as 'moving' so the UI stays stable.
    emitUpdate({
      lat: update.lat, lng: update.lng, accuracy: update.accuracy,
      speed: update.speed, distanceAdded: 0,
      sessionDistance: update.sessionDistance,
      todayDistance: getTodayDistance(), totalOdo,
      status: 'moving',
    });
    return;
  }

  // All other statuses (waiting, accuracy_ignored, jump_ignored) pass through unchanged.
  emitUpdate({
    lat: update.lat, lng: update.lng, accuracy: update.accuracy,
    speed: update.speed, distanceAdded: update.distAdded,
    sessionDistance: update.sessionDistance,
    todayDistance: getTodayDistance(), totalOdo,
    status: update.status,
  });
};

// ─── Permission helpers ────────────────────────────────────────────────────────

const BG_PERM_KEY = 'gps_background_permission';
const BG_PERM_AWAITING_KEY = 'gps_background_awaiting';

export async function checkLocationPermission(): Promise<LocationPermissionState> {
  if (isNative()) {
    try {
      const status: PermissionStatus = await Geolocation.checkPermissions();
      if (status.location === 'denied') {
        // If foreground was revoked, clear background flag too
        localStorage.removeItem(BG_PERM_KEY);
        return 'denied';
      }
      if (status.location === 'granted') {
        const hasBackground = localStorage.getItem(BG_PERM_KEY) === 'true';
        return hasBackground ? 'background' : 'foreground';
      }
      return 'undetermined';
    } catch { return 'undetermined'; }
  } else {
    if (!navigator.permissions) return navigator.geolocation ? 'undetermined' : 'denied';
    try {
      const result = await navigator.permissions.query({ name: 'geolocation' });
      if (result.state === 'granted') return 'foreground';
      if (result.state === 'denied') return 'denied';
      return 'undetermined';
    } catch { return 'undetermined'; }
  }
}

/**
 * Request foreground location permission.
 * Must be called before requestBackgroundLocationPermission.
 */
export async function requestLocationPermission(): Promise<PermissionRequestResult> {
  if (isNative()) {
    try {
      const status = await Geolocation.requestPermissions({ permissions: ['location'] });
      if (status.location === 'denied') return { status: 'denied' };
      if (status.location === 'granted') return { status: 'granted_foreground' };
      return { status: 'denied' };
    } catch { return { status: 'denied' }; }
  } else {
    return new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(
        () => resolve({ status: 'granted_foreground' }),
        err => resolve(err.code === err.PERMISSION_DENIED ? { status: 'denied' } : { status: 'granted_foreground' }),
        { timeout: 10000 }
      );
    });
  }
}

/**
 * Request background location permission.
 * On Android 11+, ACCESS_BACKGROUND_LOCATION cannot be prompted inline —
 * the user must enable "Allow all the time" from App Settings.
 * This function verifies foreground is granted first, then opens App Settings.
 * Sets a flag so the UI can confirm when the user returns.
 */
export async function requestBackgroundLocationPermission(): Promise<PermissionRequestResult> {
  if (!isNative()) return { status: 'denied' };
  try {
    const current = await Geolocation.checkPermissions();
    // Guard: must have foreground before requesting background
    if (current.location !== 'granted') return { status: 'denied' };

    // Mark that we are waiting for the user to grant background in Settings
    localStorage.setItem(BG_PERM_AWAITING_KEY, 'true');
    await openAppSettings();
    return { status: 'needs_settings' };
  } catch {
    return { status: 'denied' };
  }
}

/**
 * Returns true if the app is currently waiting for the user to confirm
 * background location from Settings (i.e. they just came back from App Settings).
 */
export function consumeBackgroundPermissionAwaiting(): boolean {
  const flag = localStorage.getItem(BG_PERM_AWAITING_KEY) === 'true';
  if (flag) localStorage.removeItem(BG_PERM_AWAITING_KEY);
  return flag;
}

export async function openAppSettings(): Promise<void> {
  if (isNative()) {
    try { window.open('app-settings:', '_system'); } catch { /* ignore */ }
  }
}

export function markBackgroundPermissionGranted() {
  localStorage.setItem(BG_PERM_KEY, 'true');
}

export function clearBackgroundPermissionGranted() {
  localStorage.removeItem(BG_PERM_KEY);
}

// ─── Tracking API ─────────────────────────────────────────────────────────────

export const gps = {
  startTracking: async (
    vehicleId: string,
    onUpdate?: (info: GPSUpdateInfo) => void
  ): Promise<boolean> => {
    if (listenerHandle) return true; // already tracking

    activeVehicleId = vehicleId;
    onUpdateCallback = onUpdate ?? null;
    sessionDistance = 0;

    try {
      // Register event listener BEFORE starting tracking
      listenerHandle = await BackgroundGps.addListener('locationUpdate', handleBGUpdate);
      await BackgroundGps.startTracking({ vehicleId });
      return true;
    } catch (e) {
      console.error('[gps] startTracking error:', e);
      listenerHandle = null;
      return false;
    }
  },

  stopTracking: async (): Promise<void> => {
    // Cancel any pending moving→stopped debounce so no ghost callback fires.
    clearStopTimer();

    try {
      await BackgroundGps.stopTracking();
    } catch { /* ignore */ }

    if (listenerHandle) {
      await listenerHandle.remove().catch(() => {});
      listenerHandle = null;
    }

    sessionDistance = 0;
    activeVehicleId = null;
    onUpdateCallback = null;
  },

  isTracking: (): boolean => listenerHandle !== null,
};
