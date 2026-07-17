import { useStorage } from './useStorage';
import { storage, type ServiceHistory } from '../lib/storage';

export function useServiceHistory(vehicleId?: string) {
  const allHistory = useStorage(storage.getHistory);
  
  const history = vehicleId 
    ? allHistory.filter(h => h.vehicleId === vehicleId)
    : allHistory;

  const addHistory = (data: Omit<ServiceHistory, 'id'>, scheduleId?: string) => {
    const newEntry = { ...data, id: crypto.randomUUID() };
    storage.setHistory([...allHistory, newEntry]);
    
    // Also update schedule — prefer exact schedule ID match, fall back to type match
    const schedules = storage.getSchedules();
    const idx = scheduleId
      ? schedules.findIndex(s => s.id === scheduleId)
      : schedules.findIndex(s => s.vehicleId === data.vehicleId && s.serviceType === data.serviceType);
    if (idx >= 0) {
      schedules[idx].lastServiceDate = data.date;
      schedules[idx].lastServiceOdometer = data.odometer;
      storage.setSchedules(schedules);
    }
    
    return newEntry.id;
  };

  const deleteHistory = (id: string) => {
    storage.setHistory(allHistory.filter(h => h.id !== id));
  };

  return { history: history.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()), addHistory, deleteHistory };
}
