import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceSchedules } from '../hooks/useServiceSchedules';
import { VehicleCard } from '../components/VehicleCard';
import { Link } from 'wouter';
import { Plus, CarFront } from 'lucide-react';
import { useSettings } from '../hooks/useSettings';
import { EmptyState } from '../components/EmptyState';

export default function Vehicles() {
  const { vehicles } = useVehicles();
  const allSchedules = useServiceSchedules().schedules;
  const { settings } = useSettings();

  return (
    <Layout title="Daftar Kendaraan" action={
      <Link href="/vehicles/new" className="text-primary hover:text-primary/80 transition-colors">
        <Plus size={24} />
      </Link>
    }>
      <div className="p-4 flex flex-col gap-4">
        {vehicles.length === 0 ? (
          <EmptyState 
            icon={CarFront}
            title="Belum Ada Kendaraan"
            description="Tambahkan kendaraan untuk mulai mencatat servis dan odometer."
            action={<Link href="/vehicles/new" className="bg-primary text-primary-foreground px-6 py-2.5 rounded-lg font-semibold inline-flex items-center gap-2"><Plus size={18}/> Tambah Kendaraan</Link>}
          />
        ) : (
          vehicles.map(v => (
            <Link key={v.id} href={`/vehicles/${v.id}`} className="block">
              <VehicleCard 
                vehicle={v} 
                schedules={allSchedules}
                isActive={v.id === settings.activeVehicleId}
              />
            </Link>
          ))
        )}
      </div>
    </Layout>
  );
}
