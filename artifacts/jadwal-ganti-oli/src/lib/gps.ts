import { storage } from './storage';
import { calculateDistance } from './utils';

let watchId: number | null = null;
let lastPosition: GeolocationPosition | null = null;
let accumulatedDistance = 0; // in km
let activeVehicleId: string | null = null;
let saveIntervalId: ReturnType<typeof setInterval> | null = null;
let onUpdateCallback: ((distance: number, totalOdo: number) => void) | null = null;

const persistDistance = () => {
  if (!activeVehicleId || accumulatedDistance <= 0) return;
  
  const vehicles = storage.getVehicles();
  const idx = vehicles.findIndex(v => v.id === activeVehicleId);
  if (idx === -1) return;
  
  const v = vehicles[idx];
  v.currentOdometer += accumulatedDistance;
  
  // Create or update today's trip
  const today = new Date().toISOString().split('T')[0];
  const trips = storage.getTrips();
  const tripIdx = trips.findIndex(t => t.vehicleId === activeVehicleId && t.date === today);
  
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
      startTime: new Date().toISOString()
    });
  }

  storage.setVehicles(vehicles);
  storage.setTrips(trips);
  
  // reset local accumulator
  accumulatedDistance = 0;
};

export const gps = {
  startTracking: (vehicleId: string, onUpdate?: (distance: number, totalOdo: number) => void) => {
    if (watchId !== null) return;
    
    activeVehicleId = vehicleId;
    onUpdateCallback = onUpdate || null;
    
    if (!navigator.geolocation) {
      console.error("Geolocation not supported");
      return false;
    }

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (lastPosition) {
          const dist = calculateDistance(
            lastPosition.coords.latitude,
            lastPosition.coords.longitude,
            pos.coords.latitude,
            pos.coords.longitude
          );
          // Only count if accuracy is somewhat decent and we moved a realistic amount
          // (ignore tiny drifts under 10 meters and crazy jumps)
          if (pos.coords.accuracy < 50 && dist > 0.01 && dist < 1.0) {
            accumulatedDistance += dist;
            
            if (onUpdateCallback) {
              const vehicles = storage.getVehicles();
              const v = vehicles.find(v => v.id === vehicleId);
              if (v) {
                onUpdateCallback(dist, v.currentOdometer + accumulatedDistance);
              }
            }
          }
        }
        lastPosition = pos;
      },
      (err) => console.error("GPS Error:", err),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 }
    );
    
    saveIntervalId = setInterval(persistDistance, 30000);
    return true;
  },
  
  stopTracking: () => {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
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
  
  isTracking: () => watchId !== null
};
