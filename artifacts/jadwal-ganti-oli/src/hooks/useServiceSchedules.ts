import { useStorage } from './useStorage';
import { storage, type ServiceSchedule } from '../lib/storage';

export function useServiceSchedules(vehicleId?: string) {
  const allSchedules = useStorage(storage.getSchedules);
  
  const schedules = vehicleId 
    ? allSchedules.filter(s => s.vehicleId === vehicleId)
    : allSchedules;

  const updateSchedule = (id: string, data: Partial<ServiceSchedule>) => {
    storage.setSchedules(allSchedules.map(s => s.id === id ? { ...s, ...data } : s));
  };

  const addSchedule = (data: Omit<ServiceSchedule, 'id'>) => {
    storage.setSchedules([...allSchedules, { ...data, id: crypto.randomUUID() }]);
  };

  const deleteSchedule = (id: string) => {
    storage.setSchedules(allSchedules.filter(s => s.id !== id));
  };

  return { schedules, updateSchedule, addSchedule, deleteSchedule };
}
