import { useState } from 'react';
import { useRoute, Link } from 'wouter';
import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceSchedules } from '../hooks/useServiceSchedules';
import { useServiceHistory } from '../hooks/useServiceHistory';
import { ServiceCard } from '../components/ServiceCard';
import { formatKm, formatDate, formatCurrency } from '../lib/utils';
import { Edit, Settings, Trash2, Plus } from 'lucide-react';
import { SERVICE_LABELS, ServiceIcon } from '../lib/constants';
import * as Dialog from '@radix-ui/react-dialog';
import { useToast } from '../hooks/use-toast';

export default function VehicleDetail() {
  const [match, params] = useRoute('/vehicles/:id');
  const id = params?.id || '';
  
  const { vehicles, deleteVehicle } = useVehicles();
  const { schedules } = useServiceSchedules(id);
  const { history, addHistory } = useServiceHistory(id);
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<'schedules' | 'history'>('schedules');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [recordingId, setRecordingId] = useState<string | null>(null);

  const handleRecordService = (scheduleId: string, serviceType: import('../lib/storage').ServiceType, customName?: string) => {
    if (!vehicle || recordingId) return;
    setRecordingId(scheduleId);
    try {
      addHistory(
        {
          vehicleId: id,
          serviceType,
          customName,
          odometer: vehicle.currentOdometer,
          date: new Date().toISOString(),
        },
        scheduleId
      );
      toast({
        title: 'Servis dicatat ✓',
        description: `${customName ?? SERVICE_LABELS[serviceType]} — ${formatKm(vehicle.currentOdometer)}`,
        duration: 3000,
      });
      // Switch to history tab so user sees the new entry
      setActiveTab('history');
    } catch (err) {
      console.error('Gagal mencatat servis:', err);
      toast({ title: 'Gagal mencatat servis', variant: 'destructive', duration: 3000 });
    } finally {
      setRecordingId(null);
    }
  };

  const vehicle = vehicles.find(v => v.id === id);

  if (!vehicle) {
    return (
      <Layout>
        <div className="p-8 text-center">Kendaraan tidak ditemukan.</div>
      </Layout>
    );
  }

  const activeSchedules = schedules.filter(s => s.isActive).sort((a,b) => {
    const diffA = (a.lastServiceOdometer + a.intervalKm) - vehicle.currentOdometer;
    const diffB = (b.lastServiceOdometer + b.intervalKm) - vehicle.currentOdometer;
    return diffA - diffB;
  });

  return (
    <Layout 
      title={vehicle.name}
      action={
        <Link href={`/vehicles/${id}/edit`} className="text-primary hover:text-primary/80">
          <Edit size={20} />
        </Link>
      }
    >
      <div className="pb-8">
        {/* Vehicle Header */}
        <div className="bg-card border-b px-4 py-6">
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold text-foreground mb-1">{vehicle.brand} {vehicle.type}</h2>
            <div className="inline-block bg-muted text-muted-foreground px-3 py-1 rounded-md font-mono text-sm uppercase tracking-widest border border-border/50">
              {vehicle.plateNumber}
            </div>
          </div>
          
          <div className="flex justify-center">
            <div className="text-center">
              <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">Total Odometer</div>
              <div className="font-mono text-4xl font-bold tracking-tighter text-primary">
                {formatKm(vehicle.currentOdometer).replace(' km', '')}
                <span className="text-lg text-muted-foreground ml-1">km</span>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border bg-card/50 sticky top-0 z-10 backdrop-blur-md">
          <button 
            className={`flex-1 py-3 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'schedules' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
            onClick={() => setActiveTab('schedules')}
          >
            Jadwal Servis
          </button>
          <button 
            className={`flex-1 py-3 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'history' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
            onClick={() => setActiveTab('history')}
          >
            Riwayat
          </button>
        </div>

        {/* Content */}
        <div className="p-4">
          {activeTab === 'schedules' ? (
            <div className="flex flex-col gap-3">
              {activeSchedules.map(schedule => (
                <ServiceCard 
                  key={schedule.id}
                  schedule={schedule}
                  currentOdometer={vehicle.currentOdometer}
                  onRecordService={() => handleRecordService(
                    schedule.id,
                    schedule.serviceType,
                    schedule.customName
                  )}
                  isRecording={recordingId === schedule.id}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {history.length === 0 ? (
                <div className="text-center p-8 text-muted-foreground text-sm">
                  Belum ada riwayat servis.
                </div>
              ) : (
                history.map(item => (
                  <div key={item.id} className="bg-card border rounded-xl p-4 shadow-sm flex gap-4">
                    <div className="mt-1 bg-muted p-2 rounded-lg text-muted-foreground self-start">
                      <ServiceIcon type={item.serviceType} size={18} />
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between items-start mb-1">
                        <h4 className="font-semibold text-foreground">
                          {item.serviceType === 'custom' ? item.customName : SERVICE_LABELS[item.serviceType]}
                        </h4>
                        <span className="text-xs font-mono bg-muted px-2 py-0.5 rounded text-muted-foreground">{formatKm(item.odometer)}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mb-2">{formatDate(item.date)} {item.workshopName ? `• ${item.workshopName}` : ''}</p>
                      {item.cost && <p className="text-sm font-semibold text-primary">{formatCurrency(item.cost)}</p>}
                      {item.notes && <p className="text-xs mt-2 text-foreground/80 italic">"{item.notes}"</p>}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
