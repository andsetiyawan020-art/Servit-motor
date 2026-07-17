import { useState, useEffect, useCallback, useRef } from 'react';
import {
  gps,
  checkLocationPermission,
  requestLocationPermission,
  openAppSettings,
  LocationPermissionState,
  GPSTrackingStatus,
  GPSUpdateInfo,
} from '../lib/gps';
import { useSettings } from './useSettings';

export type GPSPermissionFlow =
  | 'idle'
  | 'requesting'
  | 'show_background_guide'
  | 'tracking'
  | 'denied'
  | 'error';

export function useGPS(vehicleId: string | null) {
  const { settings } = useSettings();

  const [isTracking, setIsTracking] = useState(gps.isTracking());
  const [permissionState, setPermissionState] = useState<LocationPermissionState>('undetermined');
  const [flow, setFlow] = useState<GPSPermissionFlow>('idle');

  // Live GPS data
  const [trackingStatus, setTrackingStatus] = useState<GPSTrackingStatus>('inactive');
  const [currentSpeed, setCurrentSpeed] = useState(0);
  const [sessionDistance, setSessionDistance] = useState(0);
  const [todayDistance, setTodayDistance] = useState(0);
  const [totalOdo, setTotalOdo] = useState(0);
  const [debugInfo, setDebugInfo] = useState<GPSUpdateInfo | null>(null);

  // ── Permission ──────────────────────────────────────────────────────────────

  const refreshPermission = useCallback(async () => {
    const state = await checkLocationPermission();
    setPermissionState(state);
    return state;
  }, []);

  useEffect(() => { refreshPermission(); }, [refreshPermission]);

  // Sync isTracking from module state every second
  useEffect(() => {
    const interval = setInterval(() => setIsTracking(gps.isTracking()), 1000);
    return () => clearInterval(interval);
  }, []);

  // Re-check permission when app returns from Settings
  useEffect(() => {
    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible') {
        await refreshPermission();
        // Do NOT auto-mark background as granted here — "returned to app" alone
        // is not proof the user chose "Allow all the time". Explicit confirmation
        // is handled by the Settings page (bgConfirmOpen dialog).
        if (flow === 'show_background_guide') {
          // Tracking is already running with foreground; just exit the guide state.
          setFlow('tracking');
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

    switch (info.status) {
      case 'moving':   setTrackingStatus('moving'); break;
      case 'stopped':  setTrackingStatus('stopped'); break;
      case 'waiting':
      case 'accuracy_ignored':
        setTrackingStatus('waiting'); break;
      // jump_ignored: keep previous status
    }
  }, []);

  // ── Start / Stop ────────────────────────────────────────────────────────────

  const startTracking = useCallback(async (): Promise<{ ok: boolean; reason?: 'no_vehicle' | 'denied' | 'error' }> => {
    if (!vehicleId) return { ok: false, reason: 'no_vehicle' };

    const currentPerm = await refreshPermission();

    if (currentPerm === 'foreground' || currentPerm === 'background') {
      const ok = await gps.startTracking(vehicleId, handleUpdate);
      if (ok) {
        setIsTracking(true);
        setTrackingStatus('waiting');
        setFlow('tracking');
        return { ok: true };
      } else {
        setFlow('error');
        return { ok: false, reason: 'error' };
      }
    }

    if (currentPerm === 'denied') { setFlow('denied'); return { ok: false, reason: 'denied' }; }

    // Undetermined — request
    setFlow('requesting');
    const result = await requestLocationPermission();

    if (result.status === 'denied') {
      setPermissionState('denied');
      setFlow('denied');
      return { ok: false, reason: 'denied' };
    }

    if (result.status === 'granted_foreground' || result.status === 'granted_background') {
      setPermissionState(result.status === 'granted_background' ? 'background' : 'foreground');
      const ok = await gps.startTracking(vehicleId, handleUpdate);
      if (ok) {
        setIsTracking(true);
        setTrackingStatus('waiting');
        setFlow(result.status === 'granted_foreground' ? 'show_background_guide' : 'tracking');
        return { ok: true };
      } else {
        setFlow('error');
        return { ok: false, reason: 'error' };
      }
    }

    // needs_settings: foreground granted, show background guide
    if (result.status === 'needs_settings') {
      setPermissionState('foreground');
      setFlow('show_background_guide');
      const ok = await gps.startTracking(vehicleId, handleUpdate);
      if (ok) { setIsTracking(true); setTrackingStatus('waiting'); return { ok: true }; }
      return { ok: false, reason: 'error' };
    }

    return { ok: false, reason: 'error' };
  }, [vehicleId, refreshPermission, handleUpdate]);

  const stopTracking = useCallback(async () => {
    await gps.stopTracking();
    setIsTracking(false);
    setTrackingStatus('inactive');
    setCurrentSpeed(0);
    setSessionDistance(0);
    setDebugInfo(null);
    setFlow('idle');
  }, []);

  const toggleTracking = useCallback(async () => {
    if (isTracking) await stopTracking();
    else await startTracking();
  }, [isTracking, startTracking, stopTracking]);

  const confirmBackgroundPermission = useCallback(async () => {
    await openAppSettings();
  }, []);

  const skipBackgroundPermission = useCallback(async () => {
    setFlow('tracking');
    if (!isTracking && vehicleId) {
      const ok = await gps.startTracking(vehicleId, handleUpdate);
      if (ok) { setIsTracking(true); setTrackingStatus('waiting'); }
    }
  }, [isTracking, vehicleId, handleUpdate]);

  return {
    isTracking,
    permissionState,
    flow,
    trackingStatus,
    currentSpeed,
    sessionDistance,
    todayDistance,
    totalOdo,
    debugInfo,
    backgroundTrackingEnabled: settings.backgroundTrackingEnabled,
    toggleTracking,
    startTracking,
    stopTracking,
    confirmBackgroundPermission,
    skipBackgroundPermission,
    refreshPermission,
  };
}
