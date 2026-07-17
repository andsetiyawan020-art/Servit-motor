import { useEffect, useState, useCallback } from 'react';
import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceSchedules } from '../hooks/useServiceSchedules';
import { useSettings } from '../hooks/useSettings';
import { useTrips } from '../hooks/useTrips';
import { Link, useLocation } from 'wouter';
import { Plus, Navigation, ChevronRight, Activity, Droplets, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { VehicleCard } from '../components/VehicleCard';
import { formatKm, formatDate, cn } from '../lib/utils';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useGPS } from '../hooks/useGPS';
import { EmptyState } from '../components/EmptyState';
import { subDays, format } from 'date-fns';
import { SERVICE_LABELS } from '../lib/constants';
import { calcServiceStatus, ServiceStatus, STATUS_COLORS } from '../lib/serviceStatus';

// ─── Component ────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [, navigate] = useLocation();
  const { vehicles, activeVehicle } = useVehicles();
  const { schedules: activeSchedules } = useServiceSchedules(activeVehicle?.id);
  const { schedules: allSchedules } = useServiceSchedules();
  const { settings } = useSettings();
  const { trips } = useTrips(activeVehicle?.id);
  const { isTracking, sessionDistance, startTracking } = useGPS(activeVehicle?.id || null);

  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsStarting, setGpsStarting] = useState(false);

  const handleQuickStart = useCallback(async () => {
    if (isTracking) { navigate('/odometer'); return; }
    setGpsError(null);
    setGpsStarting(true);
    const result = await startTracking();
    setGpsStarting(false);
    if (result.ok) {
      navigate('/odometer');
    } else {
      setGpsError(
        result.reason === 'denied'
          ? 'Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan perangkat.'
          : result.reason === 'no_vehicle'
          ? 'Pilih kendaraan terlebih dahulu sebelum memulai tracking.'
          : 'Gagal memulai tracking GPS. Pastikan GPS aktif dan coba lagi.'
      );
    }
  }, [isTracking, startTracking, navigate]);

  // Chart data: last 7 days
  const chartData = Array.from({ length: 7 }).map((_, i) => {
    const d = subDays(new Date(), 6 - i);
    const dateStr = format(d, 'yyyy-MM-dd');
    const trip = trips.find(t => t.date === dateStr);
    return { day: format(d, 'EE'), km: trip ? trip.distance : 0 };
  });

  const todayTrip = trips.find(t => t.date === new Date().toISOString().split('T')[0]);
  const todayKm = (todayTrip?.distance ?? 0) + (isTracking ? sessionDistance : 0);

  if (vehicles.length === 0) {
    return (
      <Layout>
        <EmptyState
          icon={Activity}
          title="Belum Ada Target Service"
          description="Tambahkan target service pertama Anda untuk mulai memantau jadwal servis."
          action={
            <Link href="/vehicles/new" className="bg-primary text-primary-foreground px-6 py-2.5 rounded-lg font-semibold inline-flex items-center gap-2">
              <Plus size={18} /> Tambah Target Service
            </Link>
          }
        />
      </Layout>
    );
  }

  // ── Build service target list using the shared calcServiceStatus ───────────
  type TargetRow = {
    id: string;
    name: string;
    vehicleId: string;
    kmSaatIni: number;
    nextOdo: number;
    odoDiff: number;
    progress: number;
    status: ServiceStatus;
  };

  const targetStatuses: TargetRow[] = vehicles.flatMap(vehicle =>
    allSchedules
      .filter(s => s.vehicleId === vehicle.id && s.isActive)
      .map(sched => {
        const { nextOdo, odoDiff, progress, status } =
          calcServiceStatus(sched, vehicle.currentOdometer, settings);
        const name = sched.customName || SERVICE_LABELS[sched.serviceType] || sched.serviceType;
        return {
          id: sched.id,
          name,
          vehicleId: vehicle.id,
          kmSaatIni: vehicle.currentOdometer,
          nextOdo,
          odoDiff,
          progress,
          status,
        };
      })
  );

  const dueTargets    = targetStatuses.filter(s => s.status === 'due');
  const urgentTargets = targetStatuses.filter(s => s.status === 'urgent');

  return (
    <Layout>
      <div className="p-4 space-y-5 pb-28">

        {/* ── Active Vehicle Card ──────────────────────────────────── */}
        {activeVehicle && (
          <section>
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Kendaraan Aktif</h2>
              <Link href="/vehicles" className="text-xs text-primary font-medium hover:underline flex items-center gap-0.5">
                Ganti <ChevronRight size={13} />
              </Link>
            </div>
            <Link href={`/vehicles/${activeVehicle.id}`} className="block">
              <VehicleCard vehicle={activeVehicle} schedules={activeSchedules} isActive />
            </Link>
          </section>
        )}

        {/* ── "Saatnya Servis" Alert ────────────────────────────────── */}
        {dueTargets.length > 0 && (
          <section className="bg-destructive/10 border border-destructive/30 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertCircle size={18} className="text-destructive flex-shrink-0" />
              <h3 className="font-bold text-destructive text-sm">Saatnya Servis!</h3>
            </div>
            <div className="space-y-1.5 mb-3">
              {dueTargets.map(s => (
                <div key={s.id} className="flex items-center gap-2 text-sm text-foreground">
                  <span className="w-2 h-2 rounded-full flex-shrink-0 bg-destructive" />
                  <span className="font-medium">{s.name}</span>
                  <span className="text-muted-foreground text-xs ml-auto">
                    {s.odoDiff === 0 ? 'servis sekarang' : `terlambat ${formatKm(Math.abs(s.odoDiff))}`}
                  </span>
                </div>
              ))}
            </div>
            <Link
              href="/vehicles/new"
              className="text-xs bg-destructive text-destructive-foreground px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5"
            >
              <Droplets size={13} /> Tambah Target Baru
            </Link>
          </section>
        )}

        {/* ── Upcoming warnings (urgent, not yet due) ───────────────── */}
        {urgentTargets.length > 0 && dueTargets.length === 0 && (
          <section className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertCircle size={16} className="text-amber-400 flex-shrink-0" />
              <h3 className="font-semibold text-amber-400 text-sm">Servis Segera</h3>
            </div>
            <div className="space-y-1.5">
              {urgentTargets.map(s => (
                <div key={s.id} className="flex items-center gap-2 text-sm">
                  <span className="w-2 h-2 rounded-full flex-shrink-0 bg-amber-400" />
                  <span className="font-medium text-foreground">{s.name}</span>
                  <span className="text-amber-400 text-xs ml-auto font-semibold">
                    sisa {formatKm(s.odoDiff)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── Target Service Cards ─────────────────────────────────── */}
        {targetStatuses.length > 0 && (
          <section>
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Target Service</h2>
              <Link href="/vehicles/new" className="text-xs text-primary font-medium hover:underline flex items-center gap-0.5">
                Tambah <ChevronRight size={13} />
              </Link>
            </div>
            <div className="space-y-2.5">
              {targetStatuses.map(s => {
                const colors = STATUS_COLORS[s.status];
                return (
                  <div
                    key={s.id}
                    className={cn('bg-card border rounded-xl p-4', colors.border)}
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-center gap-2">
                        <Droplets
                          size={15}
                          className={
                            s.status === 'due' || s.status === 'urgent'
                              ? 'text-destructive'
                              : s.status === 'warning'
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }
                        />
                        <span className="font-semibold text-sm">{s.name}</span>
                      </div>

                      {s.status === 'due' ? (
                        <span className="text-[10px] bg-destructive/20 text-destructive font-bold px-2 py-0.5 rounded-full border border-destructive/40">
                          SERVIS SEKARANG
                        </span>
                      ) : s.status === 'urgent' ? (
                        <span className="text-[10px] bg-amber-500/20 text-amber-400 font-bold px-2 py-0.5 rounded-full border border-amber-500/40">
                          SEGERA
                        </span>
                      ) : s.status === 'warning' ? (
                        <span className="text-[10px] bg-amber-500/10 text-amber-400 font-medium px-2 py-0.5 rounded-full border border-amber-500/30">
                          MENDEKATI
                        </span>
                      ) : (
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-400 font-medium px-2 py-0.5 rounded-full border border-emerald-500/30">
                          OK
                        </span>
                      )}
                    </div>

                    {/* Progress bar */}
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden mb-2">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          s.status === 'due' || s.status === 'urgent'
                            ? 'bg-destructive'
                            : s.status === 'warning'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        )}
                        style={{ width: `${s.progress}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        {s.odoDiff > 0 ? (
                          <span>Sisa <span className="font-semibold text-foreground">{formatKm(s.odoDiff)}</span></span>
                        ) : s.odoDiff === 0 ? (
                          <span className="text-destructive font-medium">Servis Sekarang</span>
                        ) : (
                          <span className="text-destructive font-medium">Terlambat {formatKm(Math.abs(s.odoDiff))}</span>
                        )}
                      </span>
                      <span>Target: {formatKm(s.nextOdo)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ── 7-Day Usage Chart ────────────────────────────────────── */}
        <section className="bg-card border rounded-xl p-4 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-semibold text-foreground text-sm">Penggunaan 7 Hari Terakhir</h2>
            <div className="text-right">
              <div className="text-xs text-muted-foreground">Hari Ini</div>
              <div className="font-bold text-primary text-sm">{formatKm(todayKm)}</div>
            </div>
          </div>
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorKm" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: '8px' }}
                  itemStyle={{ color: 'hsl(var(--foreground))' }}
                  labelStyle={{ color: 'hsl(var(--muted-foreground))', marginBottom: '4px' }}
                />
                <Area type="monotone" dataKey="km" stroke="hsl(var(--primary))" strokeWidth={2} fillOpacity={1} fill="url(#colorKm)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

      </div>

      {/* ── GPS Error Toast ───────────────────────────────────────────── */}
      {gpsError && (
        <div className="fixed bottom-36 right-4 left-4 z-50 flex items-start gap-2 rounded-xl bg-destructive/90 text-white px-4 py-3 shadow-lg text-sm backdrop-blur-sm">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1">{gpsError}</span>
          <button onClick={() => setGpsError(null)} className="shrink-0 opacity-80 hover:opacity-100">
            <X size={16} />
          </button>
        </div>
      )}

      {/* ── Floating GPS Button ──────────────────────────────────────── */}
      <button
        onClick={handleQuickStart}
        disabled={gpsStarting}
        className={cn(
          'fixed bottom-24 right-4 p-4 rounded-full shadow-lg flex items-center justify-center z-40 transition-all duration-300',
          isTracking
            ? 'bg-destructive text-white animate-pulse shadow-destructive/40'
            : gpsStarting
            ? 'bg-primary/60 text-white cursor-wait'
            : 'bg-primary text-white shadow-primary/40 hover:scale-105'
        )}
      >
        <Navigation size={24} fill={isTracking ? 'currentColor' : 'none'} />
      </button>
    </Layout>
  );
}
