import { useState, useEffect } from 'react';
import { gps } from '../lib/gps';

export function useGPS(vehicleId: string | null) {
  const [isTracking, setIsTracking] = useState(gps.isTracking());
  const [sessionDistance, setSessionDistance] = useState(0);

  // Sync state if it was started elsewhere
  useEffect(() => {
    const interval = setInterval(() => {
      setIsTracking(gps.isTracking());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const toggleTracking = async () => {
    if (!vehicleId) return;

    if (isTracking) {
      gps.stopTracking();
      setIsTracking(false);
    } else {
      const ok = await navigator.permissions?.query({ name: 'geolocation' }).then(p => p.state !== 'denied').catch(() => true);
      if (!ok) {
        alert('Akses lokasi ditolak. Silakan izinkan di pengaturan browser.');
        return;
      }
      
      const success = gps.startTracking(vehicleId, (dist) => {
        setSessionDistance(prev => prev + dist);
      });
      setIsTracking(success || false);
    }
  };

  return { isTracking, sessionDistance, toggleTracking };
}
