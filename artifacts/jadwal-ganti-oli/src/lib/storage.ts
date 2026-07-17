export interface Vehicle {
  id: string;
  name: string;
  brand: string;
  type: string;
  year: number;
  plateNumber: string;
  currentOdometer: number;
  createdAt: string;
  updatedAt: string;
}

export type ServiceType = 
  | 'engine_oil'
  | 'differential_oil'
  | 'transmission_oil'
  | 'oil_filter'
  | 'air_filter'
  | 'spark_plugs'
  | 'brake_pads'
  | 'cvt_service'
  | 'custom';

export interface ServiceSchedule {
  id: string;
  vehicleId: string;
  serviceType: ServiceType;
  customName?: string;
  intervalKm: number;
  intervalDays: number;
  lastServiceOdometer: number;
  lastServiceDate: string;
  notes?: string;
  isActive: boolean;
}

export interface ServiceHistory {
  id: string;
  vehicleId: string;
  serviceType: ServiceType;
  customName?: string;
  odometer: number;
  date: string;
  notes?: string;
  cost?: number;
  workshopName?: string;
}

export interface Trip {
  id: string;
  vehicleId: string;
  date: string;
  startOdometer: number;
  endOdometer: number;
  distance: number;
  startTime?: string;
  endTime?: string;
}

export interface OdometerLog {
  id: string;
  vehicleId: string;
  date: string;
  odometer: number;
  source: 'manual' | 'gps';
}

export interface AppSettings {
  darkMode: boolean;
  activeVehicleId: string | null;
  notificationsEnabled: boolean;
  urgentThresholdKm: number;
  warningThresholdKm: number;
  urgentThresholdDays: number;
  warningThresholdDays: number;
  /** Android Foreground Service background GPS tracking */
  backgroundTrackingEnabled: boolean;
}

// Storage keys
const KEYS = {
  VEHICLES: 'jgo_vehicles',
  SCHEDULES: 'jgo_schedules',
  HISTORY: 'jgo_history',
  TRIPS: 'jgo_trips',
  ODOMETER_LOGS: 'jgo_odometer_logs',
  SETTINGS: 'jgo_settings',
};

// Initial state seed
const DEFAULT_SETTINGS: AppSettings = {
  darkMode: true,
  activeVehicleId: null,
  notificationsEnabled: false,
  urgentThresholdKm: 500,
  warningThresholdKm: 1000,
  urgentThresholdDays: 7,
  warningThresholdDays: 30,
  backgroundTrackingEnabled: true,
};

// Types helpers
export const storage = {
  getVehicles: (): Vehicle[] => JSON.parse(localStorage.getItem(KEYS.VEHICLES) || '[]'),
  setVehicles: (data: Vehicle[]) => {
    localStorage.setItem(KEYS.VEHICLES, JSON.stringify(data));
    window.dispatchEvent(new Event('storage-updated'));
  },

  getSchedules: (): ServiceSchedule[] => JSON.parse(localStorage.getItem(KEYS.SCHEDULES) || '[]'),
  setSchedules: (data: ServiceSchedule[]) => {
    localStorage.setItem(KEYS.SCHEDULES, JSON.stringify(data));
    window.dispatchEvent(new Event('storage-updated'));
  },

  getHistory: (): ServiceHistory[] => JSON.parse(localStorage.getItem(KEYS.HISTORY) || '[]'),
  setHistory: (data: ServiceHistory[]) => {
    localStorage.setItem(KEYS.HISTORY, JSON.stringify(data));
    window.dispatchEvent(new Event('storage-updated'));
  },

  getTrips: (): Trip[] => JSON.parse(localStorage.getItem(KEYS.TRIPS) || '[]'),
  setTrips: (data: Trip[]) => {
    localStorage.setItem(KEYS.TRIPS, JSON.stringify(data));
    window.dispatchEvent(new Event('storage-updated'));
  },

  getOdometerLogs: (): OdometerLog[] => JSON.parse(localStorage.getItem(KEYS.ODOMETER_LOGS) || '[]'),
  setOdometerLogs: (data: OdometerLog[]) => {
    localStorage.setItem(KEYS.ODOMETER_LOGS, JSON.stringify(data));
    window.dispatchEvent(new Event('storage-updated'));
  },

  getSettings: (): AppSettings => {
    const data = localStorage.getItem(KEYS.SETTINGS);
    return data ? { ...DEFAULT_SETTINGS, ...JSON.parse(data) } : DEFAULT_SETTINGS;
  },
  setSettings: (data: AppSettings) => {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(data));
    window.dispatchEvent(new Event('storage-updated'));
  },

  exportAll: () => {
    return JSON.stringify({
      vehicles: storage.getVehicles(),
      schedules: storage.getSchedules(),
      history: storage.getHistory(),
      trips: storage.getTrips(),
      odometerLogs: storage.getOdometerLogs(),
      settings: storage.getSettings(),
    });
  },

  importAll: (json: string) => {
    try {
      const data = JSON.parse(json);
      if (data.vehicles) localStorage.setItem(KEYS.VEHICLES, JSON.stringify(data.vehicles));
      if (data.schedules) localStorage.setItem(KEYS.SCHEDULES, JSON.stringify(data.schedules));
      if (data.history) localStorage.setItem(KEYS.HISTORY, JSON.stringify(data.history));
      if (data.trips) localStorage.setItem(KEYS.TRIPS, JSON.stringify(data.trips));
      if (data.odometerLogs) localStorage.setItem(KEYS.ODOMETER_LOGS, JSON.stringify(data.odometerLogs));
      if (data.settings) localStorage.setItem(KEYS.SETTINGS, JSON.stringify(data.settings));
      window.dispatchEvent(new Event('storage-updated'));
      return true;
    } catch (e) {
      console.error('Failed to import data', e);
      return false;
    }
  },

  clearAll: () => {
    Object.values(KEYS).forEach(key => localStorage.removeItem(key));
    window.dispatchEvent(new Event('storage-updated'));
  },
  
  initSeed: () => {
    if (localStorage.getItem(KEYS.VEHICLES)) return; // already seeded

    const vehicleId = crypto.randomUUID();
    const now = new Date().toISOString();
    
    // Create vehicle
    const vehicle: Vehicle = {
      id: vehicleId,
      name: "Motor Harian",
      brand: "Honda",
      type: "Beat",
      year: 2022,
      plateNumber: "B 1234 XYZ",
      currentOdometer: 15432,
      createdAt: now,
      updatedAt: now,
    };
    
    storage.setVehicles([vehicle]);
    storage.setSettings({ ...DEFAULT_SETTINGS, activeVehicleId: vehicleId });

    // Schedules
    const defaultSchedules: ServiceSchedule[] = [
      { id: crypto.randomUUID(), vehicleId, serviceType: 'engine_oil', intervalKm: 3000, intervalDays: 90, lastServiceOdometer: 13500, lastServiceDate: new Date(Date.now() - 60*24*60*60*1000).toISOString(), isActive: true },
      { id: crypto.randomUUID(), vehicleId, serviceType: 'differential_oil', intervalKm: 10000, intervalDays: 365, lastServiceOdometer: 10000, lastServiceDate: new Date(Date.now() - 150*24*60*60*1000).toISOString(), isActive: true },
      { id: crypto.randomUUID(), vehicleId, serviceType: 'transmission_oil', intervalKm: 20000, intervalDays: 730, lastServiceOdometer: 0, lastServiceDate: new Date(Date.now() - 300*24*60*60*1000).toISOString(), isActive: true },
      { id: crypto.randomUUID(), vehicleId, serviceType: 'oil_filter', intervalKm: 6000, intervalDays: 180, lastServiceOdometer: 10000, lastServiceDate: new Date(Date.now() - 150*24*60*60*1000).toISOString(), isActive: true },
      { id: crypto.randomUUID(), vehicleId, serviceType: 'air_filter', intervalKm: 10000, intervalDays: 365, lastServiceOdometer: 10000, lastServiceDate: new Date(Date.now() - 150*24*60*60*1000).toISOString(), isActive: true },
      { id: crypto.randomUUID(), vehicleId, serviceType: 'spark_plugs', intervalKm: 15000, intervalDays: 365, lastServiceOdometer: 0, lastServiceDate: new Date(Date.now() - 300*24*60*60*1000).toISOString(), isActive: true },
      { id: crypto.randomUUID(), vehicleId, serviceType: 'brake_pads', intervalKm: 20000, intervalDays: 365, lastServiceOdometer: 12000, lastServiceDate: new Date(Date.now() - 100*24*60*60*1000).toISOString(), isActive: true },
      { id: crypto.randomUUID(), vehicleId, serviceType: 'cvt_service', intervalKm: 8000, intervalDays: 180, lastServiceOdometer: 8000, lastServiceDate: new Date(Date.now() - 200*24*60*60*1000).toISOString(), isActive: true },
    ];
    
    storage.setSchedules(defaultSchedules);
    
    // History
    storage.setHistory([
      { id: crypto.randomUUID(), vehicleId, serviceType: 'engine_oil', odometer: 13500, date: new Date(Date.now() - 60*24*60*60*1000).toISOString(), cost: 55000, workshopName: 'AHASS Kebayoran' },
      { id: crypto.randomUUID(), vehicleId, serviceType: 'brake_pads', odometer: 12000, date: new Date(Date.now() - 100*24*60*60*1000).toISOString(), cost: 45000, workshopName: 'Bengkel Umum' },
    ]);
  }
};
