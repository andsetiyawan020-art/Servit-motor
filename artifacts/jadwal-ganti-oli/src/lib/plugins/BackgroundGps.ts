/**
 * BackgroundGps — Custom Capacitor plugin for background GPS tracking
 *
 * On native Android: delegates to BackgroundGpsPlugin.kt which runs a
 * Foreground Service, keeping GPS alive when screen is off.
 *
 * On web: falls back to navigator.geolocation.watchPosition (foreground only).
 *
 * Both paths apply the same three filters:
 *   1. Accuracy  > 20 m   → ignored
 *   2. Calc speed > 180 km/h → GPS jump, ignored
 *   3. Effective speed < 5 km/h → stopped, distance not added
 */

import { registerPlugin, WebPlugin, PluginListenerHandle } from '@capacitor/core';
import { calculateDistance } from '../utils';

// ─── Shared types ─────────────────────────────────────────────────────────────

export type BGGpsStatus =
  | 'inactive'
  | 'waiting'           // valid fix, but first point
  | 'stopped'           // speed < 5 km/h
  | 'moving'            // speed ≥ 5 km/h — distance added
  | 'accuracy_ignored'  // accuracy > 20 m
  | 'jump_ignored';     // calculated speed > 180 km/h

export interface BGGpsUpdate {
  lat: number;
  lng: number;
  accuracy: number;   // metres
  speed: number;      // km/h (effective)
  distAdded: number;  // km added this tick
  sessionDistance: number; // km total this session
  status: BGGpsStatus;
}

export interface BackgroundGpsPlugin {
  /** Start tracking. On native, starts the Foreground Service. */
  startTracking(options: { vehicleId?: string }): Promise<void>;
  /** Stop tracking. On native, stops the Foreground Service. */
  stopTracking(): Promise<void>;
  /** Returns whether the tracking service is currently active. */
  isTracking(): Promise<{ tracking: boolean }>;
  /**
   * Update the persistent notification text (Android only).
   * Called from JS after computing the latest odometer/speed.
   */
  updateNotification(options: {
    title: string;
    text: string;
  }): Promise<void>;
  /** Listen for GPS position updates (fired on every accepted fix). */
  addListener(
    eventName: 'locationUpdate',
    listenerFunc: (update: BGGpsUpdate) => void,
  ): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}

// ─── Constants ─────────────────────────────────────────────────────────────────

const MAX_ACCURACY_M = 20;
const MIN_SPEED_KMH = 5;
const MAX_SPEED_KMH = 180;

// ─── Web implementation ────────────────────────────────────────────────────────

class BackgroundGpsWeb extends WebPlugin implements BackgroundGpsPlugin {
  private watchId: number | null = null;
  private lastPos: { lat: number; lng: number; timestamp: number } | null = null;
  private sessionDistance = 0;
  private _listeners: ((update: BGGpsUpdate) => void)[] = [];

  async startTracking(): Promise<void> {
    if (this.watchId !== null) return;
    if (!navigator.geolocation) throw new Error('Geolocation not available');

    this.lastPos = null;
    this.sessionDistance = 0;

    this.watchId = navigator.geolocation.watchPosition(
      (pos) => this._handlePosition(pos),
      (err) => console.error('[BackgroundGps] error:', err),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 },
    );
  }

  async stopTracking(): Promise<void> {
    if (this.watchId !== null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
    this.lastPos = null;
    this.sessionDistance = 0;
  }

  async isTracking(): Promise<{ tracking: boolean }> {
    return { tracking: this.watchId !== null };
  }

  async updateNotification(): Promise<void> {
    // No-op on web — no persistent notification
  }

  private _handlePosition(pos: GeolocationPosition): void {
    const { latitude: lat, longitude: lng, accuracy, speed: rawSpeedMs } = pos.coords;
    const timestamp = pos.timestamp;

    const base: BGGpsUpdate = {
      lat, lng, accuracy,
      speed: 0, distAdded: 0,
      sessionDistance: this.sessionDistance,
      status: 'inactive',
    };

    // Filter 1: accuracy
    if (accuracy > MAX_ACCURACY_M) {
      this._emit({ ...base, status: 'accuracy_ignored' });
      return;
    }

    // First fix
    if (!this.lastPos) {
      this.lastPos = { lat, lng, timestamp };
      this._emit({ ...base, status: 'waiting' });
      return;
    }

    const distKm = calculateDistance(this.lastPos.lat, this.lastPos.lng, lat, lng);
    const timeDeltaH = (timestamp - this.lastPos.timestamp) / 3_600_000;
    const calcSpeedKmh = timeDeltaH > 0 ? distKm / timeDeltaH : 0;
    const gpsSpeed = rawSpeedMs !== null && rawSpeedMs >= 0 ? rawSpeedMs * 3.6 : null;
    const effectiveSpeed = gpsSpeed ?? calcSpeedKmh;

    // Filter 2: jump
    if (calcSpeedKmh > MAX_SPEED_KMH) {
      this._emit({ ...base, speed: calcSpeedKmh, status: 'jump_ignored' });
      return;
    }

    this.lastPos = { lat, lng, timestamp };

    // Filter 3: stopped
    if (effectiveSpeed < MIN_SPEED_KMH) {
      this._emit({ ...base, speed: effectiveSpeed, status: 'stopped' });
      return;
    }

    // Moving — add distance
    this.sessionDistance += distKm;
    this._emit({
      lat, lng, accuracy,
      speed: effectiveSpeed,
      distAdded: distKm,
      sessionDistance: this.sessionDistance,
      status: 'moving',
    });
  }

  private _emit(update: BGGpsUpdate): void {
    // Fire Capacitor event listeners (registered via addListener)
    this.notifyListeners('locationUpdate', update);
  }
}

// ─── Plugin registration ───────────────────────────────────────────────────────

const BackgroundGps = registerPlugin<BackgroundGpsPlugin>('BackgroundGps', {
  web: () => new BackgroundGpsWeb(),
});

export default BackgroundGps;
