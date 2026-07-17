import { useStorage } from './useStorage';
import { storage, type Vehicle, type ServiceSchedule } from '../lib/storage';

export function useVehicles() {
  const vehicles = useStorage(storage.getVehicles);
  const settings = useStorage(storage.getSettings);
  
  const activeVehicle = vehicles.find(v => v.id === settings.activeVehicleId) || vehicles[0];

  const addVehicle = (
    data: Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'>,
    options?: { skipDefaultSchedules?: boolean }
  ) => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const v = { ...data, id, createdAt: now, updatedAt: now };
    const newVehicles = [...vehicles, v];
    storage.setVehicles(newVehicles);

    if (!options?.skipDefaultSchedules) {
      // Default schedules
      const defaultSchedules: ServiceSchedule[] = [
        { id: crypto.randomUUID(), vehicleId: id, serviceType: 'engine_oil', intervalKm: 3000, intervalDays: 90, lastServiceOdometer: data.currentOdometer, lastServiceDate: now, isActive: true },
        { id: crypto.randomUUID(), vehicleId: id, serviceType: 'differential_oil', intervalKm: 10000, intervalDays: 365, lastServiceOdometer: data.currentOdometer, lastServiceDate: now, isActive: true },
        { id: crypto.randomUUID(), vehicleId: id, serviceType: 'transmission_oil', intervalKm: 20000, intervalDays: 730, lastServiceOdometer: data.currentOdometer, lastServiceDate: now, isActive: true },
        { id: crypto.randomUUID(), vehicleId: id, serviceType: 'oil_filter', intervalKm: 6000, intervalDays: 180, lastServiceOdometer: data.currentOdometer, lastServiceDate: now, isActive: true },
        { id: crypto.randomUUID(), vehicleId: id, serviceType: 'air_filter', intervalKm: 10000, intervalDays: 365, lastServiceOdometer: data.currentOdometer, lastServiceDate: now, isActive: true },
        { id: crypto.randomUUID(), vehicleId: id, serviceType: 'spark_plugs', intervalKm: 15000, intervalDays: 365, lastServiceOdometer: data.currentOdometer, lastServiceDate: now, isActive: true },
        { id: crypto.randomUUID(), vehicleId: id, serviceType: 'brake_pads', intervalKm: 20000, intervalDays: 365, lastServiceOdometer: data.currentOdometer, lastServiceDate: now, isActive: true },
        { id: crypto.randomUUID(), vehicleId: id, serviceType: 'cvt_service', intervalKm: 8000, intervalDays: 180, lastServiceOdometer: data.currentOdometer, lastServiceDate: now, isActive: true },
      ];
      storage.setSchedules([...storage.getSchedules(), ...defaultSchedules]);
    }

    // Set as active if it's the first
    if (newVehicles.length === 1 || !settings.activeVehicleId) {
      storage.setSettings({ ...settings, activeVehicleId: id });
    }
    return id;
  };

  const updateVehicle = (id: string, data: Partial<Vehicle>) => {
    storage.setVehicles(vehicles.map(v => v.id === id ? { ...v, ...data, updatedAt: new Date().toISOString() } : v));
  };

  const deleteVehicle = (id: string) => {
    storage.setVehicles(vehicles.filter(v => v.id !== id));
    storage.setSchedules(storage.getSchedules().filter(s => s.vehicleId !== id));
    storage.setHistory(storage.getHistory().filter(h => h.vehicleId !== id));
    storage.setTrips(storage.getTrips().filter(t => t.vehicleId !== id));
    if (settings.activeVehicleId === id) {
      const remaining = vehicles.filter(v => v.id !== id);
      storage.setSettings({ ...settings, activeVehicleId: remaining[0]?.id || null });
    }
  };

  return { vehicles, activeVehicle, addVehicle, updateVehicle, deleteVehicle };
}
