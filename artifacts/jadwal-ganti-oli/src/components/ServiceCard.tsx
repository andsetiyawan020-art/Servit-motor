import { cn, formatKm, formatDate } from '../lib/utils';
import { ServiceType, ServiceSchedule } from '../lib/storage';
import { SERVICE_LABELS, ServiceIcon } from '../lib/constants';
import { differenceInDays, parseISO } from 'date-fns';
import { Check, Edit, History } from 'lucide-react';

interface Props {
  schedule: ServiceSchedule;
  currentOdometer: number;
  onRecordService?: () => void;
  onEdit?: () => void;
  isRecording?: boolean;
}

export function ServiceCard({ schedule, currentOdometer, onRecordService, onEdit, isRecording }: Props) {
  const nextOdo = schedule.lastServiceOdometer + schedule.intervalKm;
  const odoDiff = nextOdo - currentOdometer;
  
  const lastDate = parseISO(schedule.lastServiceDate);
  const nextDate = new Date(lastDate.getTime() + schedule.intervalDays * 24 * 60 * 60 * 1000);
  const daysDiff = differenceInDays(nextDate, new Date());

  const isUrgent = odoDiff <= 500 || daysDiff <= 7;
  const isWarning = odoDiff <= 1500 || daysDiff <= 30;

  let statusColor = "bg-success";
  let statusText = "text-success";
  let bgGradient = "from-success/5";
  
  if (isUrgent) {
    statusColor = "bg-destructive";
    statusText = "text-destructive";
    bgGradient = "from-destructive/10";
  } else if (isWarning) {
    statusColor = "bg-warning";
    statusText = "text-warning";
    bgGradient = "from-warning/10";
  }

  const progress = Math.min(100, Math.max(0, ((currentOdometer - schedule.lastServiceOdometer) / schedule.intervalKm) * 100));

  return (
    <div className={cn("rounded-xl border bg-card overflow-hidden shadow-sm transition-all duration-300 relative bg-gradient-to-br to-transparent via-transparent", bgGradient)}>
      <div className="p-4">
        <div className="flex justify-between items-start mb-3">
          <div className="flex items-center gap-3">
            <div className={cn("p-2.5 rounded-xl text-white", statusColor)}>
              <ServiceIcon type={schedule.serviceType} size={20} />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">
                {schedule.serviceType === 'custom' ? schedule.customName : SERVICE_LABELS[schedule.serviceType]}
              </h3>
              <p className={cn("text-xs font-medium", statusText)}>
                {odoDiff > 0 ? `Sisa ${formatKm(odoDiff)}` : odoDiff === 0 ? 'Servis Sekarang' : `Terlambat ${formatKm(Math.abs(odoDiff))}`} 
                <span className="text-muted-foreground font-normal mx-1">•</span> 
                {daysDiff > 0 ? `${daysDiff} hari` : 'Terlewat'}
              </p>
            </div>
          </div>
          
          {onEdit && (
            <button onClick={onEdit} className="p-2 text-muted-foreground hover:bg-muted rounded-full">
              <Edit size={16} />
            </button>
          )}
        </div>

        <div className="space-y-1.5 mt-4">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Progress Interval</span>
            <span className="font-medium text-foreground">{Math.round(progress)}%</span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div 
              className={cn("h-full transition-all duration-1000 ease-out rounded-full", statusColor)} 
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-4 text-xs bg-muted/30 p-2.5 rounded-lg border border-border/50">
          <div>
            <p className="text-muted-foreground mb-0.5">Terakhir (Odo/Tgl)</p>
            <p className="font-medium text-foreground">{formatKm(schedule.lastServiceOdometer)}</p>
            <p className="text-muted-foreground">{formatDate(schedule.lastServiceDate)}</p>
          </div>
          <div className="text-right">
            <p className="text-muted-foreground mb-0.5">Target Berikutnya</p>
            <p className="font-medium text-foreground">{formatKm(nextOdo)}</p>
            <p className="text-muted-foreground">{formatDate(nextDate.toISOString())}</p>
          </div>
        </div>

        {onRecordService && (
          <button 
            onClick={onRecordService}
            disabled={isRecording}
            className="w-full mt-4 flex items-center justify-center gap-2 bg-primary text-primary-foreground hover:bg-primary/90 py-2.5 rounded-lg text-sm font-semibold transition-transform active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Check size={16} />
            {isRecording ? 'Menyimpan…' : 'Catat Servis'}
          </button>
        )}
      </div>
    </div>
  );
}
