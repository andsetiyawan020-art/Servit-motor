import { Capacitor } from '@capacitor/core';
import { Geolocation, PermissionStatus } from '@capacitor/geolocation';
import { storage } from './storage';
import { calculateDistance } from './utils';

// ─── Types ────────────────────────────────────────────────────────────────────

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

export type GPSTrackingStatus =
  | 'inactive'   // not started
  | 'waiting'    // started but no valid fix yet
  | 'stopped'    // fix received, speed < 5 km/h
  | 'moving';    // fix received, speed >= 5 km/h

export type GPSUpdateInfo = {
  lat: number;
  lng: number;
  accuracy: number;         // metres
  speed: number;            // km/h (effective)
  distanceAdded: number;    // km added this tick (0 if filtered out)
  sessionDistance: number;  // km total this session
  todayDistance: number;    // km today (from storage)
  totalOdo: number;         // vehicle odometer after this update
  status: GPSTrackingStatus | 'accuracy_ignored' | 'jump_ignored';
};

// ─── Module state ─────────────────────────────────────────────────────────────

let watchId: string | null = null;
let webWatchId: number | null = null;

type LastPos = { lat: number; lng: number; timestamp: number };
let lastPosition: LastPos | null = null;

let sessionDistance = 0;   // km accumulated this session (display only — NOT reset on persist)
let activeVehicleId: string | null = null;
let onUpdateCallback: ((info: GPSUpdateInfo) => void) | null = null;

const isNative = () => Capacitor.isNativePlatform();

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_ACCURACY_M = 20;      // ignore positions with accuracy worse than this
const MIN_SPEED_KMH = 5;        // minimum speed to count distance
const MAX_SPEED_KMH = 180;      // above this → GPS jump, ignore

// ─── Immediate persistence ────────────────────────────────────────────────────

/**
 * Persist a single delta (km) directly to the active vehicle's odometer
 * and update / create today's trip record. Called on every valid movement tick.
 */
const persistDelta = (deltaKm: number): number => {
  if (!activeVehicleId || deltaKm <= 0) return 0;

  const vehicles = storage.getVehicles();
  const idx = vehicles.findIndex((v) => v.id === activeVehicleId);
  if (idx === -1) return 0;

  vehicles[idx].currentOdometer += deltaKm;
  const newOdo = vehicles[idx].currentOdometer;

  const today = new Date().toISOString().split('T')[0];
  const trips = storage.getTrips();
  const tripIdx = trips.findIndex(
    (t) => t.vehicleId === activeVehicleId && t.date === today
  );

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

/** Read today's trip distance for the active vehicle from storage. */
const getTodayDistance = (): number => {
  if (!activeVehicleId) return 0;
  const today = new Date().toISOString().split('T')[0];
  const trips = storage.getTrips();
  const trip = trips.find(
    (t) => t.vehicleId === activeVehicleId && t.date === today
  );
  return trip?.distance ?? 0;
};

// ─── Core position handler ────────────────────────────────────────────────────

/**
 * Processes each new GPS fix.
 *
 * Filters:
 *  1. Accuracy > MAX_ACCURACY_M  → ignore (noisy fix)
 *  2. Calculated speed > MAX_SPEED_KMH → ignore (GPS jump)
 *  3. Effective speed < MIN_SPEED_KMH  → stopped, no distance added
 *
 * If all filters pass, adds the Haversine distance to the odometer immediately.
 */
const handleNewPosition = (
  lat: number,
  lng: number,
  accuracy: number,
  rawSpeedMs: number | null,   // from GPS chipset, m/s; null if unavailable
  timestamp: number            // ms epoch
) => {
  // ── Filter 1: accuracy ──────────────────────────────────────────────────────
  if (accuracy > MAX_ACCURACY_M) {
    const vehicles = storage.getVehicles();
    const v = vehicles.find((v) => v.id === activeVehicleId);
    onUpdateCallback?.({
      lat,
      lng,
      accuracy,
      speed: 0,
      distanceAdded: 0,
      sessionDistance,
      todayDistance: getTodayDistance(),
      totalOdo: v?.currentOdometer ?? 0,
      status: 'accuracy_ignored',
    });
    return;
  }

  // First fix — just record position, emit waiting status
  if (!lastPosition) {
    lastPosition = { lat, lng, timestamp };
    const vehicles = storage.getVehicles();
    const v = vehicles.find((v) => v.id === activeVehicleId);
    onUpdateCallback?.({
      lat,
      lng,
      accuracy,
      speed: 0,
      distanceAdded: 0,
      sessionDistance,
      todayDistance: getTodayDistance(),
      totalOdo: v?.currentOdometer ?? 0,
      status: 'waiting',
    });
    return;
  }

  // ── Speed calculation ────────────────────────────────────────────────────────
  const distKm = calculateDistance(lastPosition.lat, lastPosition.lng, lat, lng);
  const timeDeltaH = (timestamp - lastPosition.timestamp) / 3_600_000; // hours
  const calculatedSpeedKmh = timeDeltaH > 0 ? distKm / timeDeltaH : 0;

  // GPS-provided speed (m/s → km/h), fallback to calculated
  const gpsSpeedKmh = rawSpeedMs !== null && rawSpeedMs >= 0 ? rawSpeedMs * 3.6 : null;
  const effectiveSpeed = gpsSpeedKmh ?? calculatedSpeedKmh;

  // ── Filter 2: GPS jump ───────────────────────────────────────────────────────
  if (calculatedSpeedKmh > MAX_SPEED_KMH) {
    const vehicles = storage.getVehicles();
    const v = vehicles.find((v) => v.id === activeVehicleId);
    onUpdateCallback?.({
      lat,
      lng,
      accuracy,
      speed: calculatedSpeedKmh,
      distanceAdded: 0,
      sessionDistance,
      todayDistance: getTodayDistance(),
      totalOdo: v?.currentOdometer ?? 0,
      status: 'jump_ignored',
    });
    // Do NOT update lastPosition — keep the last good fix
    return;
  }

  // Accept this position as the new last position
  lastPosition = { lat, lng, timestamp };

  // ── Filter 3: minimum speed ──────────────────────────────────────────────────
  if (effectiveSpeed < MIN_SPEED_KMH) {
    const vehicles = storage.getVehicles();
    const v = vehicles.find((v) => v.id === activeVehicleId);
    onUpdateCallback?.({
      lat,
      lng,
      accuracy,
      speed: effectiveSpeed,
      distanceAdded: 0,
      sessionDistance,
      todayDistance: getTodayDistance(),
      totalOdo: v?.currentOdometer ?? 0,
      status: 'stopped',
    });
    return;
  }

  // ── Valid movement — add distance immediately ─────────────────────────────────
  sessionDistance += distKm;
  const newOdo = persistDelta(distKm);

  onUpdateCallback?.({
    lat,
    lng,
    accuracy,
    speed: effectiveSpeed,
    distanceAdded: distKm,
    sessionDistance,
    todayDistance: getTodayDistance(),
    totalOdo: newOdo,
    status: 'moving',
  });
};

// ─── Permission helpers ────────────────────────────────────────────────────────

export async function checkLocationPermission(): Promise<LocationPermissionState> {
  if (isNative()) {
    try {
      const status: PermissionStatus = await Geolocation.checkPermissions();
      if (status.location === 'denied') return 'denied';
      if (status.location === 'granted') {
        const hasBackground = localStorage.getItem('gps_background_permission') === 'true';
        return hasBackground ? 'background' : 'foreground';
      }
      return 'undetermined';
    } catch {
      return 'undetermined';
    }
  } else {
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

export async function requestLocationPermission(): Promise<PermissionRequestResult> {
  if (isNative()) {
    try {
      const status = await Geolocation.requestPermissions({ permissions: ['location'] });
      if (status.location === 'denied') return { status: 'denied' };
      if (status.location === 'granted') return { status: 'needs_settings' };
      return { status: 'denied' };
    } catch (e) {
      console.error('Permission request error:', e);
      return { status: 'denied' };
    }
  } else {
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

export async function openAppSettings(): Promise<void> {
  if (isNative()) {
    try {
      window.open('app-settings:', '_system');
    } catch {
      // ignore
    }
  }
}

export function markBackgroundPermissionGranted() {
  localStorage.setItem('gps_background_permission', 'true');
}

// ─── Tracking API ─────────────────────────────────────────────────────────────

export const gps = {
  startTracking: async (
    vehicleId: string,
    onUpdate?: (info: GPSUpdateInfo) => void
  ): Promise<boolean> => {
    if (watchId !== null || webWatchId !== null) return true;

    activeVehicleId = vehicleId;
    onUpdateCallback = onUpdate || null;
    sessionDistance = 0;
    lastPosition = null;

    if (isNative()) {
      try {
        watchId = await Geolocation.watchPosition(
          { enableHighAccuracy: true, timeout: 10000 },
          (pos, err) => {
            if (err || !pos) return;
            handleNewPosition(
              pos.coords.latitude,
              pos.coords.longitude,
              pos.coords.accuracy,
              pos.coords.speed,
              pos.timestamp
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
            pos.coords.accuracy,
            pos.coords.speed,
            pos.timestamp
          ),
        (err) => console.error('GPS error:', err),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 }
      );
    }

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
    lastPosition = null;
    sessionDistance = 0;
    activeVehicleId = null;
    onUpdateCallback = null;
  },

  isTracking: () => watchId !== null || webWatchId !== null,
};
