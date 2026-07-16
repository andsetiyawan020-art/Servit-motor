import { useStorage } from './useStorage';
import { storage } from '../lib/storage';

export function useTrips(vehicleId?: string) {
  const allTrips = useStorage(storage.getTrips);
  
  const trips = vehicleId 
    ? allTrips.filter(t => t.vehicleId === vehicleId)
    : allTrips;

  return { trips: trips.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()) };
}
