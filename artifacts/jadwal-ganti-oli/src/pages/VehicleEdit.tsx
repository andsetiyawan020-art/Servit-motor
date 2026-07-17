import { useState } from 'react';
import { useRoute, Link, useLocation } from 'wouter';
import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceSchedules } from '../hooks/useServiceSchedules';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save, Trash2, AlertTriangle, Droplets, ChevronDown, ChevronUp, Target, Calendar } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { cn } from '../lib/utils';
import type { ServiceType } from '../lib/storage';
import { useSettings } from '../hooks/useSettings';

// ─── Schema ───────────────────────────────────────────────────────────────────

const schema = z.object({
  // Vehicle basics
  name: z.string().min(1, 'Nama kendaraan wajib diisi'),
  brand: z.string().min(1, 'Merek wajib diisi'),
  type: z.string().min(1, 'Tipe wajib diisi'),
  year: z.coerce.number().min(1900).max(new Date().getFullYear() + 1),
  plateNumber: z.string().min(1, 'Plat nomor wajib diisi'),
  currentOdometer: z.coerce.number().min(0),

  // Oli Mesin
  engineOilIntervalKm: z.coerce.number().min(100, 'Min 100 km'),
  engineOilLastOdo: z.coerce.number().min(0),
  engineOilLastDate: z.string().min(1, 'Tanggal wajib diisi'),

  // Oli Gardan
  differentialOilIntervalKm: z.coerce.number().min(100, 'Min 100 km'),
  differentialOilLastOdo: z.coerce.number().min(0),
  differentialOilLastDate: z.string().min(1, 'Tanggal wajib diisi'),

  // Oli Transmisi
  transmissionOilIntervalKm: z.coerce.number().min(100, 'Min 100 km'),
  transmissionOilLastOdo: z.coerce.number().min(0),
  transmissionOilLastDate: z.string().min(1, 'Tanggal wajib diisi'),
});

type FormData = z.infer<typeof schema>;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** ISO string → YYYY-MM-DD for date input */
const toDateInput = (iso: string) => {
  if (!iso) return new Date().toISOString().split('T')[0];
  return iso.split('T')[0];
};

/** YYYY-MM-DD → ISO midnight string */
const toISO = (dateStr: string) => new Date(dateStr + 'T00:00:00').toISOString();

const formatKm = (n: number) =>
  n.toLocaleString('id-ID', { maximumFractionDigits: 0 }) + ' km';

// ─── Sub-component: Oil Service Section ───────────────────────────────────────

type OilSectionProps = {
  label: string;
  color: string;
  intervalField: keyof FormData;
  lastOdoField: keyof FormData;
  lastDateField: keyof FormData;
  register: ReturnType<typeof useForm<FormData>>['register'];
  errors: ReturnType<typeof useForm<FormData>>['formState']['errors'];
  watch: Record<string, unknown>;
  currentOdo: number;
};

function OilSection({
  label, color,
  intervalField, lastOdoField, lastDateField,
  register, errors, watch, currentOdo,
}: OilSectionProps) {
  const [open, setOpen] = useState(true);
  const { settings } = useSettings();

  const intervalVal = Number(watch[intervalField] ?? 0);
  const lastOdoVal = Number(watch[lastOdoField] ?? 0);
  const target = lastOdoVal + intervalVal;
  const remaining = target - currentOdo;
  const isDue = remaining <= 0;
  const isUrgent = !isDue && remaining <= settings.urgentThresholdKm;
  const isWarning = !isDue && !isUrgent && remaining <= settings.warningThresholdKm;
  const pct = intervalVal > 0
    ? Math.min(100, Math.max(0, ((currentOdo - lastOdoVal) / intervalVal) * 100))
    : 0;

  return (
    <div className={cn('rounded-xl border overflow-hidden', isDue ? 'border-destructive/50' : 'border-border')}>
      {/* Header */}
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className={cn(
          'w-full flex items-center justify-between px-4 py-3 text-sm font-semibold',
          isDue ? 'bg-destructive/10 text-destructive' : 'bg-muted/40 text-foreground'
        )}
      >
        <div className="flex items-center gap-2">
          <Droplets size={15} className={color} />
          {label}
          {isDue && (
            <span className="text-[10px] bg-destructive text-destructive-foreground px-2 py-0.5 rounded-full font-bold">
              SAATNYA GANTI
            </span>
          )}
        </div>
        {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>

      {open && (
        <div className="p-4 space-y-4 bg-card">
          {/* Progress bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Progress ke ganti berikutnya</span>
              <span className={isDue ? 'text-destructive font-semibold' : ''}>
                {isDue ? 'Terlampaui!' : `sisa ${formatKm(remaining)}`}
              </span>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  isDue || isUrgent ? 'bg-destructive' : isWarning ? 'bg-amber-500' : 'bg-emerald-500'
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Servis terakhir: {formatKm(lastOdoVal)}</span>
              <span>Target: {formatKm(target)}</span>
            </div>
          </div>

          {/* Interval */}
          <div>
            <label className="block text-xs font-medium mb-1 text-muted-foreground uppercase tracking-wide">
              Interval Ganti (km)
            </label>
            <input
              type="number"
              {...register(intervalField)}
              className="w-full bg-background border rounded-lg px-3 py-2 font-mono text-sm"
            />
            {errors[intervalField] && (
              <p className="text-xs text-destructive mt-1">
                {(errors[intervalField] as { message?: string })?.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Last Service Odometer */}
            <div>
              <label className="block text-xs font-medium mb-1 text-muted-foreground uppercase tracking-wide">
                Odometer Terakhir (km)
              </label>
              <input
                type="number"
                {...register(lastOdoField)}
                className="w-full bg-background border rounded-lg px-3 py-2 font-mono text-sm"
              />
              {errors[lastOdoField] && (
                <p className="text-xs text-destructive mt-1">
                  {(errors[lastOdoField] as { message?: string })?.message}
                </p>
              )}
            </div>

            {/* Last Service Date */}
            <div>
              <label className="block text-xs font-medium mb-1 text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                <Calendar size={10} /> Tanggal Terakhir
              </label>
              <input
                type="date"
                {...register(lastDateField)}
                className="w-full bg-background border rounded-lg px-3 py-2 text-sm"
              />
              {errors[lastDateField] && (
                <p className="text-xs text-destructive mt-1">
                  {(errors[lastDateField] as { message?: string })?.message}
                </p>
              )}
            </div>
          </div>

          {/* Target display */}
          <div className={cn(
            'flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs',
            isDue
              ? 'bg-destructive/10 border border-destructive/30 text-destructive'
              : 'bg-muted/50 text-muted-foreground'
          )}>
            <Target size={12} />
            <span>
              Target servis berikutnya:{' '}
              <span className="font-bold font-mono">{formatKm(target)}</span>
              {isDue && (
                <span className="ml-1 font-normal">
                  (sudah terlampaui {formatKm(Math.abs(remaining))})
                </span>
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function VehicleEdit() {
  const [match, params] = useRoute('/vehicles/:id/edit');
  const id = params?.id || '';
  const [, setLocation] = useLocation();

  const { vehicles, updateVehicle, deleteVehicle } = useVehicles();
  const { schedules, updateSchedule, addSchedule } = useServiceSchedules(id);
  const vehicle = vehicles.find(v => v.id === id);
  const [isDeleting, setIsDeleting] = useState(false);

  // Find the 3 oil schedules (may be null for older data without them)
  const engineOil = schedules.find(s => s.serviceType === 'engine_oil');
  const differentialOil = schedules.find(s => s.serviceType === 'differential_oil');
  const transmissionOil = schedules.find(s => s.serviceType === 'transmission_oil');

  const form = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: vehicle ? {
      name: vehicle.name,
      brand: vehicle.brand,
      type: vehicle.type,
      year: vehicle.year,
      plateNumber: vehicle.plateNumber,
      currentOdometer: vehicle.currentOdometer,

      engineOilIntervalKm: engineOil?.intervalKm ?? 3000,
      engineOilLastOdo: engineOil?.lastServiceOdometer ?? vehicle.currentOdometer,
      engineOilLastDate: toDateInput(engineOil?.lastServiceDate ?? new Date().toISOString()),

      differentialOilIntervalKm: differentialOil?.intervalKm ?? 8000,
      differentialOilLastOdo: differentialOil?.lastServiceOdometer ?? vehicle.currentOdometer,
      differentialOilLastDate: toDateInput(differentialOil?.lastServiceDate ?? new Date().toISOString()),

      transmissionOilIntervalKm: transmissionOil?.intervalKm ?? 24000,
      transmissionOilLastOdo: transmissionOil?.lastServiceOdometer ?? vehicle.currentOdometer,
      transmissionOilLastDate: toDateInput(transmissionOil?.lastServiceDate ?? new Date().toISOString()),
    } : {}
  });

  const { register, handleSubmit, control, formState: { errors } } = form;
  const watched = useWatch({ control }) as Record<string, number | string>;
  const currentOdo = Number(watched.currentOdometer ?? vehicle?.currentOdometer ?? 0);

  if (!vehicle) return <Layout><div className="p-8 text-center">Kendaraan tidak ditemukan.</div></Layout>;

  // ── Helpers to upsert a schedule ──────────────────────────────────────────

  const upsertSchedule = (
    existing: typeof engineOil,
    serviceType: ServiceType,
    intervalKm: number,
    lastServiceOdometer: number,
    lastServiceDate: string
  ) => {
    const data = { intervalKm, lastServiceOdometer, lastServiceDate };
    if (existing) {
      updateSchedule(existing.id, data);
    } else {
      addSchedule({
        vehicleId: id,
        serviceType,
        intervalKm,
        intervalDays: 365,
        lastServiceOdometer,
        lastServiceDate,
        isActive: true,
      });
    }
  };

  // ── Submit ────────────────────────────────────────────────────────────────

  const onSubmit = (data: FormData) => {
    // Update vehicle basics
    updateVehicle(id, {
      name: data.name,
      brand: data.brand,
      type: data.type,
      year: data.year,
      plateNumber: data.plateNumber,
      currentOdometer: data.currentOdometer,
    });

    // Update / create oil schedules
    upsertSchedule(engineOil, 'engine_oil', data.engineOilIntervalKm, data.engineOilLastOdo, toISO(data.engineOilLastDate));
    upsertSchedule(differentialOil, 'differential_oil', data.differentialOilIntervalKm, data.differentialOilLastOdo, toISO(data.differentialOilLastDate));
    upsertSchedule(transmissionOil, 'transmission_oil', data.transmissionOilIntervalKm, data.transmissionOilLastOdo, toISO(data.transmissionOilLastDate));

    setLocation(`/vehicles/${id}`);
  };

  const handleDelete = () => {
    deleteVehicle(id);
    setLocation('/vehicles');
  };

  // ── Field label helpers (for mapped style) ────────────────────────────────

  const inputClass = 'w-full bg-background border rounded-lg px-3 py-2 text-sm';

  return (
    <Layout
      title="Edit Kendaraan"
      action={
        <Link href={`/vehicles/${id}`} className="text-muted-foreground hover:text-foreground text-sm">
          Batal
        </Link>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="p-4 space-y-5">

        {/* ── Info Dasar ─────────────────────────────────────────────── */}
        <section className="bg-card border rounded-xl p-4 space-y-4 shadow-sm">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">
            Informasi Kendaraan
          </h3>

          <div>
            <label className="block text-sm font-medium mb-1.5">Nama Panggilan</label>
            <input {...register('name')} className={inputClass} />
            {errors.name && <p className="text-xs text-destructive mt-1">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Merek</label>
              <input {...register('brand')} className={inputClass} />
              {errors.brand && <p className="text-xs text-destructive mt-1">{errors.brand.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Tipe/Model</label>
              <input {...register('type')} className={inputClass} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5">Tahun</label>
              <input type="number" {...register('year')} className={inputClass} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Plat Nomor</label>
              <input {...register('plateNumber')} className={cn(inputClass, 'uppercase')} />
            </div>
          </div>

          <div className="bg-primary/5 border border-primary/20 rounded-lg p-3">
            <label className="block text-sm font-semibold mb-1.5 text-primary">Odometer Saat Ini (km)</label>
            <input
              type="number"
              {...register('currentOdometer')}
              className="w-full bg-background border rounded-lg px-3 py-2 font-mono text-lg font-bold"
            />
            {errors.currentOdometer && (
              <p className="text-xs text-destructive mt-1">{errors.currentOdometer.message}</p>
            )}
          </div>
        </section>

        {/* ── Target Servis ──────────────────────────────────────────── */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest px-1">
            Target Servis Oli
          </h3>

          <OilSection
            label="Oli Mesin"
            color="text-amber-400"
            intervalField="engineOilIntervalKm"
            lastOdoField="engineOilLastOdo"
            lastDateField="engineOilLastDate"
            register={register}
            errors={errors}
            watch={watched}
            currentOdo={currentOdo}
          />

          <OilSection
            label="Oli Gardan"
            color="text-sky-400"
            intervalField="differentialOilIntervalKm"
            lastOdoField="differentialOilLastOdo"
            lastDateField="differentialOilLastDate"
            register={register}
            errors={errors}
            watch={watched}
            currentOdo={currentOdo}
          />

          <OilSection
            label="Oli Transmisi"
            color="text-violet-400"
            intervalField="transmissionOilIntervalKm"
            lastOdoField="transmissionOilLastOdo"
            lastDateField="transmissionOilLastDate"
            register={register}
            errors={errors}
            watch={watched}
            currentOdo={currentOdo}
          />
        </section>

        {/* ── Save Button ────────────────────────────────────────────── */}
        <button
          type="submit"
          className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3.5 rounded-xl font-bold text-base shadow-lg shadow-primary/20"
        >
          <Save size={18} /> Simpan Perubahan
        </button>

        {/* ── Delete ─────────────────────────────────────────────────── */}
        <Dialog.Root open={isDeleting} onOpenChange={setIsDeleting}>
          <Dialog.Trigger asChild>
            <button
              type="button"
              className="w-full flex items-center justify-center gap-2 bg-transparent text-destructive py-3 rounded-xl font-bold border border-destructive/30 hover:bg-destructive/5 transition-colors"
            >
              <Trash2 size={18} /> Hapus Kendaraan
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 animate-in fade-in" />
            <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card p-6 rounded-2xl w-[90%] max-w-sm z-50 shadow-2xl border">
              <div className="flex flex-col items-center text-center">
                <div className="w-12 h-12 bg-destructive/10 text-destructive rounded-full flex items-center justify-center mb-4">
                  <AlertTriangle size={24} />
                </div>
                <Dialog.Title className="text-lg font-bold mb-2">Hapus Kendaraan?</Dialog.Title>
                <Dialog.Description className="text-sm text-muted-foreground mb-6">
                  Tindakan ini tidak dapat dibatalkan. Semua riwayat servis, jadwal, dan log perjalanan akan dihapus.
                </Dialog.Description>
                <div className="flex gap-3 w-full">
                  <Dialog.Close asChild>
                    <button type="button" className="flex-1 py-2.5 rounded-lg border font-semibold hover:bg-muted">
                      Batal
                    </button>
                  </Dialog.Close>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="flex-1 py-2.5 rounded-lg bg-destructive text-destructive-foreground font-semibold"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        {/* Bottom padding for nav */}
        <div className="h-4" />
      </form>
    </Layout>
  );
}
