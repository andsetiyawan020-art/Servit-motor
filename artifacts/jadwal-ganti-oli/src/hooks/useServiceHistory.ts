import { useStorage } from './useStorage';
import { storage, type ServiceHistory } from '../lib/storage';

export function useServiceHistory(vehicleId?: string) {
  const allHistory = useStorage(storage.getHistory);
  
  const history = vehicleId 
    ? allHistory.filter(h => h.vehicleId === vehicleId)
    : allHistory;

  const addHistory = (data: Omit<ServiceHistory, 'id'>) => {
    const newEntry = { ...data, id: crypto.randomUUID() };
    storage.setHistory([...allHistory, newEntry]);
    
    // Also update schedule
    const schedules = storage.getSchedules();
    const idx = schedules.findIndex(s => s.vehicleId === data.vehicleId && s.serviceType === data.serviceType);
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
