import { Vehicle, ServiceSchedule } from '../lib/storage';
import { formatKm } from '../lib/utils';
import { AlertTriangle, AlertCircle, CheckCircle2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { calcVehicleUrgency } from '../lib/serviceStatus';
import { useSettings } from '../hooks/useSettings';

export function UrgencyBadge({ type, count }: { type: 'urgent' | 'warning' | 'good'; count: number }) {
  if (count === 0 && type !== 'good') return null;

  if (type === 'urgent')
    return (
      <div className="flex items-center gap-1 text-xs font-semibold bg-destructive/10 text-destructive px-2 py-1 rounded-md border border-destructive/20">
        <AlertTriangle size={12} />
        <span>{count} Merah</span>
      </div>
    );

  if (type === 'warning')
    return (
      <div className="flex items-center gap-1 text-xs font-semibold bg-warning/10 text-warning px-2 py-1 rounded-md border border-warning/20">
        <AlertCircle size={12} />
        <span>{count} Kuning</span>
      </div>
    );

  return (
    <div className="flex items-center gap-1 text-xs font-semibold bg-success/10 text-success px-2 py-1 rounded-md border border-success/20">
      <CheckCircle2 size={12} />
      <span>Aman</span>
    </div>
  );
}

export function VehicleCard({
  vehicle,
  schedules,
  isActive,
  onClick,
}: {
  vehicle: Vehicle;
  schedules: ServiceSchedule[];
  isActive?: boolean;
  onClick?: () => void;
}) {
  const { settings } = useSettings();
  const vSchedules = schedules.filter(s => s.vehicleId === vehicle.id && s.isActive);
  const { urgent, warning } = calcVehicleUrgency(vSchedules, vehicle.currentOdometer, settings);

  return (
    <div
      onClick={onClick}
      className={cn(
        'bg-card border p-4 rounded-xl shadow-sm transition-all cursor-pointer hover:border-primary/50 relative overflow-hidden',
        isActive && 'ring-2 ring-primary border-transparent',
      )}
    >
      {isActive && (
        <div className="absolute top-0 right-0 w-16 h-16 bg-primary/10 rounded-bl-full -z-0" />
      )}
      <div className="flex justify-between items-start mb-2 relative z-10">
        <div>
          <h3 className="font-bold text-lg text-foreground">{vehicle.name}</h3>
          <p className="text-sm text-muted-foreground">
            {vehicle.brand} {vehicle.type} • {vehicle.plateNumber}
          </p>
        </div>
      </div>

      <div className="my-4 bg-background border rounded-lg p-3 relative z-10">
        <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
          Odometer
        </div>
        <div className="font-mono text-2xl font-bold tracking-tight text-foreground">
          {formatKm(vehicle.currentOdometer)}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 relative z-10 mt-2">
        {urgent > 0 ? <UrgencyBadge type="urgent" count={urgent} /> : null}
        {warning > 0 ? <UrgencyBadge type="warning" count={warning} /> : null}
        {urgent === 0 && warning === 0 && <UrgencyBadge type="good" count={1} />}
      </div>
    </div>
  );
}
