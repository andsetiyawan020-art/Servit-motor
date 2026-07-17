import { useState } from 'react';
import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceSchedules } from '../hooks/useServiceSchedules';
import { useLocation } from 'wouter';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save } from 'lucide-react';
import { Link } from 'wouter';

const schema = z.object({
  namaTarget: z.string().min(1, 'Nama target wajib diisi'),
  kmSaatIni: z.coerce.number().min(0, 'KM saat ini tidak valid'),
  targetKm: z.coerce.number().min(1, 'Target KM wajib diisi dan lebih dari 0'),
});

type FormData = z.infer<typeof schema>;

export default function VehicleNew() {
  const [, setLocation] = useLocation();
  const { addVehicle } = useVehicles();
  const { addSchedule } = useServiceSchedules();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      kmSaatIni: 0,
      targetKm: 3000,
    }
  });

  const onSubmit = (data: FormData) => {
    setIsSubmitting(true);
    setTimeout(() => {
      const vehicleId = addVehicle(
        {
          name: data.namaTarget,
          brand: '-',
          type: '-',
          year: new Date().getFullYear(),
          plateNumber: '-',
          currentOdometer: data.kmSaatIni,
        },
        { skipDefaultSchedules: true }
      );

      const now = new Date().toISOString();
      addSchedule({
        vehicleId,
        serviceType: 'custom',
        customName: data.namaTarget,
        intervalKm: data.targetKm,
        intervalDays: 0,
        lastServiceOdometer: data.kmSaatIni,
        lastServiceDate: now,
        isActive: true,
      });

      setLocation('/');
    }, 400);
  };

  return (
    <Layout title="Tambah Target Service" action={
      <Link href="/" className="text-muted-foreground hover:text-foreground">
        Batal
      </Link>
    }>
      <div className="p-4">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 bg-card border rounded-xl p-5 shadow-sm">

          <div>
            <label className="block text-sm font-medium mb-1.5 text-foreground">Nama Target</label>
            <input
              {...register('namaTarget')}
              placeholder="Cth: Oli Mesin, Oli Gardan, CVT"
              className="w-full bg-background border border-input rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            />
            {errors.namaTarget && <p className="text-destructive text-xs mt-1">{errors.namaTarget.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5 text-foreground">KM Saat Ini</label>
            <input
              type="number"
              inputMode="numeric"
              {...register('kmSaatIni')}
              placeholder="Cth: 24500"
              className="w-full bg-background border border-input rounded-lg px-3 py-2 text-foreground font-mono text-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-xs text-muted-foreground mt-1">KM odometer saat ini</p>
            {errors.kmSaatIni && <p className="text-destructive text-xs mt-1">{errors.kmSaatIni.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5 text-foreground">Target KM</label>
            <input
              type="number"
              inputMode="numeric"
              {...register('targetKm')}
              placeholder="Cth: 3000, 5000, 10000"
              className="w-full bg-background border border-input rounded-lg px-3 py-2 text-foreground font-mono text-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-xs text-muted-foreground mt-1">Interval servis — KM Servis Berikutnya = KM Saat Ini + Target KM</p>
            {errors.targetKm && <p className="text-destructive text-xs mt-1">{errors.targetKm.message}</p>}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 rounded-xl font-bold mt-4 hover:bg-primary/90 transition-transform active:scale-[0.98] disabled:opacity-70 disabled:active:scale-100"
          >
            {isSubmitting ? 'Menyimpan...' : <><Save size={18} /> Simpan Target</>}
          </button>
        </form>
      </div>
    </Layout>
  );
}
