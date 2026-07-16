import { storage } from './storage';
import { differenceInDays, parseISO } from 'date-fns';

export const notifications = {
  requestPermission: async () => {
    if (!('Notification' in window)) return false;
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  },
  
  checkSchedules: () => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    
    const settings = storage.getSettings();
    if (!settings.notificationsEnabled) return;

    const vehicles = storage.getVehicles();
    const schedules = storage.getSchedules();
    const lastNotifiedDate = localStorage.getItem('jgo_last_notified');
    const today = new Date().toISOString().split('T')[0];
    
    if (lastNotifiedDate === today) return; // Already checked today

    let urgentCount = 0;

    for (const v of vehicles) {
      const vSchedules = schedules.filter(s => s.vehicleId === v.id && s.isActive);
      for (const s of vSchedules) {
        const nextOdo = s.lastServiceOdometer + s.intervalKm;
        const odoDiff = nextOdo - v.currentOdometer;
        
        const nextDate = new Date(parseISO(s.lastServiceDate).getTime() + (s.intervalDays * 24 * 60 * 60 * 1000));
        const daysDiff = differenceInDays(nextDate, new Date());

        if (odoDiff <= settings.urgentThresholdKm || daysDiff <= settings.urgentThresholdDays) {
          urgentCount++;
        }
      }
    }

    if (urgentCount > 0) {
      new Notification('Jadwal Servis Kendaraan', {
        body: `Ada ${urgentCount} jadwal servis yang harus segera dilakukan!`,
        icon: '/pwa-192x192.png'
      });
      localStorage.setItem('jgo_last_notified', today);
    }
  }
};
