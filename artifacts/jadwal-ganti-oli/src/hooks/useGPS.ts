import { useState, useEffect, useCallback } from 'react';
import {
  gps,
  checkLocationPermission,
  requestLocationPermission,
  openAppSettings,
  markBackgroundPermissionGranted,
  LocationPermissionState,
  GPSTrackingStatus,
  GPSUpdateInfo,
} from '../lib/gps';

export type GPSPermissionFlow =
  | 'idle'
  | 'requesting'
  | 'show_background_guide'
  | 'tracking'
  | 'denied'
  | 'error';

export function useGPS(vehicleId: string | null) {
  const [isTracking, setIsTracking] = useState(gps.isTracking());
  const [permissionState, setPermissionState] = useState<LocationPermissionState>('undetermined');
  const [flow, setFlow] = useState<GPSPermissionFlow>('idle');

  // Live GPS data
  const [trackingStatus, setTrackingStatus] = useState<GPSTrackingStatus>('inactive');
  const [currentSpeed, setCurrentSpeed] = useState(0);       // km/h
  const [sessionDistance, setSessionDistance] = useState(0); // km this session
  const [todayDistance, setTodayDistance] = useState(0);     // km today
  const [totalOdo, setTotalOdo] = useState(0);               // vehicle odometer
  const [debugInfo, setDebugInfo] = useState<GPSUpdateInfo | null>(null);

  // ── Permission ──────────────────────────────────────────────────────────────

  const refreshPermission = useCallback(async () => {
    const state = await checkLocationPermission();
    setPermissionState(state);
    return state;
  }, []);

  useEffect(() => {
    refreshPermission();
  }, [refreshPermission]);

  // Sync isTracking from module state
  useEffect(() => {
    const interval = setInterval(() => {
      setIsTracking(gps.isTracking());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Re-check permission after returning from Settings
  useEffect(() => {
    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible') {
        const state = await refreshPermission();
        if (flow === 'show_background_guide' && state !== 'denied') {
          markBackgroundPermissionGranted();
          setFlow('idle');
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [flow, refreshPermission]);

  // ── GPS update handler ──────────────────────────────────────────────────────

  const handleUpdate = useCallback((info: GPSUpdateInfo) => {
    setDebugInfo(info);
    setCurrentSpeed(info.speed);
    setSessionDistance(info.sessionDistance);
    setTodayDistance(info.todayDistance);
    setTotalOdo(info.totalOdo);

    // Map info.status → GPSTrackingStatus for the UI
    switch (info.status) {
      case 'moving':
        setTrackingStatus('moving');
        break;
      case 'stopped':
        setTrackingStatus('stopped');
        break;
      case 'waiting':
      case 'accuracy_ignored':
        setTrackingStatus('waiting');
        break;
      case 'jump_ignored':
        // Keep previous tracking status; just update debug info
        break;
    }
  }, []);

  // ── Start / Stop ────────────────────────────────────────────────────────────

  const startTracking = useCallback(async () => {
    if (!vehicleId) return;

    const currentPerm = await refreshPermission();

    if (currentPerm === 'foreground' || currentPerm === 'background') {
      const ok = await gps.startTracking(vehicleId, handleUpdate);
      if (ok) {
        setIsTracking(true);
        setTrackingStatus('waiting');
        setFlow('tracking');
      } else {
        setFlow('error');
      }
      return;
    }

    if (currentPerm === 'denied') {
      setFlow('denied');
      return;
    }

    // Undetermined — request
    setFlow('requesting');
    const result = await requestLocationPermission();

    if (result.status === 'denied') {
      setPermissionState('denied');
      setFlow('denied');
      return;
    }

    if (result.status === 'granted_foreground' || result.status === 'granted_background') {
      setPermissionState(result.status === 'granted_background' ? 'background' : 'foreground');
      const ok = await gps.startTracking(vehicleId, handleUpdate);
      if (ok) {
        setIsTracking(true);
        setTrackingStatus('waiting');
        setFlow(result.status === 'granted_foreground' ? 'show_background_guide' : 'tracking');
      } else {
        setFlow('error');
      }
      return;
    }

    // needs_settings: foreground granted on Android, prompt background guide
    if (result.status === 'needs_settings') {
      setPermissionState('foreground');
      setFlow('show_background_guide');
      const ok = await gps.startTracking(vehicleId, handleUpdate);
      if (ok) {
        setIsTracking(true);
        setTrackingStatus('waiting');
      }
    }
  }, [vehicleId, refreshPermission, handleUpdate]);

  const stopTracking = useCallback(() => {
    gps.stopTracking();
    setIsTracking(false);
    setTrackingStatus('inactive');
    setCurrentSpeed(0);
    setSessionDistance(0);
    setDebugInfo(null);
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
    await openAppSettings();
  }, []);

  const skipBackgroundPermission = useCallback(async () => {
    setFlow('tracking');
    if (!isTracking && vehicleId) {
      const ok = await gps.startTracking(vehicleId, handleUpdate);
      if (ok) {
        setIsTracking(true);
        setTrackingStatus('waiting');
      }
    }
  }, [isTracking, vehicleId, handleUpdate]);

  return {
    isTracking,
    permissionState,
    flow,
    // Live data
    trackingStatus,
    currentSpeed,
    sessionDistance,
    todayDistance,
    totalOdo,
    debugInfo,
    // Actions
    toggleTracking,
    startTracking,
    stopTracking,
    confirmBackgroundPermission,
    skipBackgroundPermission,
    refreshPermission,
  };
}
