import { useState, useEffect, useCallback } from 'react';
import {
  gps,
  checkLocationPermission,
  requestLocationPermission,
  openAppSettings,
  markBackgroundPermissionGranted,
  LocationPermissionState,
} from '../lib/gps';

export type GPSPermissionFlow =
  | 'idle'
  | 'requesting'
  | 'show_background_guide'  // Panduan "Izinkan Sepanjang Waktu"
  | 'tracking'
  | 'denied'
  | 'error';

export function useGPS(vehicleId: string | null) {
  const [isTracking, setIsTracking] = useState(gps.isTracking());
  const [sessionDistance, setSessionDistance] = useState(0);
  const [permissionState, setPermissionState] = useState<LocationPermissionState>('undetermined');
  const [flow, setFlow] = useState<GPSPermissionFlow>('idle');

  // Check permission on mount and after returning from Settings
  const refreshPermission = useCallback(async () => {
    const state = await checkLocationPermission();
    setPermissionState(state);
    return state;
  }, []);

  useEffect(() => {
    refreshPermission();
  }, [refreshPermission]);

  // Keep isTracking in sync
  useEffect(() => {
    const interval = setInterval(() => {
      setIsTracking(gps.isTracking());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Listen for app-resume (coming back from Settings on Android)
  useEffect(() => {
    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible') {
        const state = await refreshPermission();
        // If user came back and permission is now granted, update flow
        if (flow === 'show_background_guide' && state !== 'denied') {
          markBackgroundPermissionGranted();
          setFlow('idle');
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [flow, refreshPermission]);

  const startTracking = useCallback(async () => {
    if (!vehicleId) return;

    const currentPerm = await refreshPermission();

    // Already have any level of permission — start tracking directly
    if (currentPerm === 'foreground' || currentPerm === 'background') {
      const ok = await gps.startTracking(vehicleId, (dist) => {
        setSessionDistance((prev) => prev + dist);
      });
      if (ok) {
        setIsTracking(true);
        setFlow('tracking');
      } else {
        setFlow('error');
      }
      return;
    }

    // Permission denied — cannot proceed
    if (currentPerm === 'denied') {
      setFlow('denied');
      return;
    }

    // Need to request permission
    setFlow('requesting');
    const result = await requestLocationPermission();

    if (result.status === 'denied') {
      setPermissionState('denied');
      setFlow('denied');
      return;
    }

    if (result.status === 'granted_foreground' || result.status === 'granted_background') {
      setPermissionState(result.status === 'granted_background' ? 'background' : 'foreground');
      const ok = await gps.startTracking(vehicleId, (dist) => {
        setSessionDistance((prev) => prev + dist);
      });
      if (ok) {
        setIsTracking(true);
        setFlow('tracking');
      } else {
        setFlow('error');
      }
      // On web after foreground granted, show background guide
      if (result.status === 'granted_foreground') {
        setFlow('show_background_guide');
      }
      return;
    }

    // needs_settings: foreground granted on Android, show background guide
    if (result.status === 'needs_settings') {
      setPermissionState('foreground');
      setFlow('show_background_guide');
      // Start tracking with foreground permission in the meantime
      const ok = await gps.startTracking(vehicleId, (dist) => {
        setSessionDistance((prev) => prev + dist);
      });
      if (ok) setIsTracking(true);
    }
  }, [vehicleId, refreshPermission]);

  const stopTracking = useCallback(() => {
    gps.stopTracking();
    setIsTracking(false);
    setSessionDistance(0);
    setFlow('idle');
  }, []);

  const toggleTracking = useCallback(async () => {
    if (isTracking) {
      stopTracking();
    } else {
      await startTracking();
    }
  }, [isTracking, startTracking, stopTracking]);

  const confirmBackgroundPermission = useCallback(async () => {
    // User tapped "Buka Pengaturan" — open app settings
    await openAppSettings();
    // After they come back, visibilitychange handler will re-check
  }, []);

  const skipBackgroundPermission = useCallback(async () => {
    // Continue with foreground only
    setFlow('tracking');
    if (!isTracking && vehicleId) {
      const ok = await gps.startTracking(vehicleId, (dist) => {
        setSessionDistance((prev) => prev + dist);
      });
      if (ok) setIsTracking(true);
    }
  }, [isTracking, vehicleId]);

  return {
    isTracking,
    sessionDistance,
    permissionState,
    flow,
    toggleTracking,
    startTracking,
    stopTracking,
    confirmBackgroundPermission,
    skipBackgroundPermission,
    refreshPermission,
  };
}
