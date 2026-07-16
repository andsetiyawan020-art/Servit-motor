import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceSchedules } from '../hooks/useServiceSchedules';
import { storage } from '../lib/storage';
import { ServiceCard } from '../components/ServiceCard';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Link } from 'wouter';

export default function Reminders() {
  const { vehicles } = useVehicles();
  const allSchedules = useServiceSchedules().schedules;
  const settings = storage.getSettings();

  // Find all urgent/warning schedules across all vehicles
  const alerts = vehicles.flatMap(v => {
    const vSchedules = allSchedules.filter(s => s.vehicleId === v.id && s.isActive);
    return vSchedules.map(s => {
      const odoDiff = (s.lastServiceOdometer + s.intervalKm) - v.currentOdometer;
      let level = 'good';
      if (odoDiff <= settings.urgentThresholdKm) level = 'urgent';
      else if (odoDiff <= settings.warningThresholdKm) level = 'warning';
      
      return { schedule: s, vehicle: v, level, odoDiff };
    }).filter(x => x.level !== 'good');
  }).sort((a, b) => a.odoDiff - b.odoDiff);

  return (
    <Layout title="Pengingat Servis" action={
      <Link href="/" className="text-muted-foreground">
        <ArrowLeft size={24} />
      </Link>
    }>
      <div className="p-4 space-y-4">
        {alerts.length === 0 ? (
          <div className="text-center p-12 mt-8 flex flex-col items-center">
            <div className="w-16 h-16 bg-success/10 text-success rounded-full flex items-center justify-center mb-4">
              <CheckCircle2 size={32} />
            </div>
            <h3 className="font-bold text-lg mb-2">Semua Aman!</h3>
            <p className="text-sm text-muted-foreground">Tidak ada jadwal servis yang mendesak dalam waktu dekat.</p>
          </div>
        ) : (
          alerts.map(({ schedule, vehicle, level }) => (
            <div key={schedule.id} className="relative">
              <div className="text-xs font-semibold text-muted-foreground mb-1 ml-1">{vehicle.name} • {vehicle.plateNumber}</div>
              <ServiceCard 
                schedule={schedule} 
                currentOdometer={vehicle.currentOdometer} 
              />
            </div>
          ))
        )}
      </div>
    </Layout>
  );
}
