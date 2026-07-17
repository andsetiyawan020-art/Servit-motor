import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceSchedules } from '../hooks/useServiceSchedules';
import { useSettings } from '../hooks/useSettings';
import { ServiceCard } from '../components/ServiceCard';
import { calcServiceStatus } from '../lib/serviceStatus';
import { CheckCircle2 } from 'lucide-react';
import { Link } from 'wouter';
import { ArrowLeft } from 'lucide-react';

export default function Reminders() {
  const { vehicles } = useVehicles();
  const allSchedules = useServiceSchedules().schedules;
  const { settings } = useSettings();

  // Find all non-OK schedules across all vehicles using the shared utility
  const alerts = vehicles
    .flatMap(v => {
      const vSchedules = allSchedules.filter(s => s.vehicleId === v.id && s.isActive);
      return vSchedules
        .map(s => {
          const { odoDiff, status } = calcServiceStatus(s, v.currentOdometer, settings);
          return { schedule: s, vehicle: v, status, odoDiff };
        })
        .filter(x => x.status !== 'ok');
    })
    .sort((a, b) => a.odoDiff - b.odoDiff);

  return (
    <Layout
      title="Pengingat Servis"
      action={
        <Link href="/" className="text-muted-foreground">
          <ArrowLeft size={24} />
        </Link>
      }
    >
      <div className="p-4 flex flex-col gap-3">
        {alerts.length === 0 ? (
          <div className="text-center p-12 mt-8 flex flex-col items-center">
            <div className="w-16 h-16 bg-success/10 text-success rounded-full flex items-center justify-center mb-4">
              <CheckCircle2 size={32} />
            </div>
            <h3 className="font-bold text-lg mb-2">Semua Aman!</h3>
            <p className="text-sm text-muted-foreground">
              Tidak ada jadwal servis yang mendesak dalam waktu dekat.
            </p>
          </div>
        ) : (
          alerts.map(({ schedule, vehicle }) => (
            <div key={schedule.id}>
              <div className="text-xs font-semibold text-muted-foreground mb-1 ml-1">
                {vehicle.name} • {vehicle.plateNumber}
              </div>
              <ServiceCard schedule={schedule} currentOdometer={vehicle.currentOdometer} />
            </div>
          ))
        )}
      </div>
    </Layout>
  );
}
