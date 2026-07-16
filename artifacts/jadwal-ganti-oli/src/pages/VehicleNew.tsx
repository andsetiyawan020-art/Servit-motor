import { useState } from 'react';
import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useLocation } from 'wouter';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save, ArrowLeft } from 'lucide-react';
import { Link } from 'wouter';

const schema = z.object({
  name: z.string().min(1, 'Nama kendaraan wajib diisi (mis. Motor Harian)'),
  brand: z.string().min(1, 'Merek wajib diisi (mis. Honda)'),
  type: z.string().min(1, 'Tipe wajib diisi (mis. Beat)'),
  year: z.coerce.number().min(1900, 'Tahun tidak valid').max(new Date().getFullYear() + 1),
  plateNumber: z.string().min(1, 'Plat nomor wajib diisi'),
  currentOdometer: z.coerce.number().min(0, 'Odometer tidak valid'),
});

type FormData = z.infer<typeof schema>;

export default function VehicleNew() {
  const [, setLocation] = useLocation();
  const { addVehicle } = useVehicles();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      year: new Date().getFullYear(),
      currentOdometer: 0
    }
  });

  const onSubmit = (data: FormData) => {
    setIsSubmitting(true);
    // Simulate slight delay for UX
    setTimeout(() => {
      const id = addVehicle(data);
      setLocation(`/vehicles/${id}`);
    }, 400);
  };

  return (
    <Layout title="Tambah Kendaraan" action={
      <Link href="/vehicles" className="text-muted-foreground hover:text-foreground">
        Batal
      </Link>
    }>
      <div className="p-4">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 bg-card border rounded-xl p-5 shadow-sm">
          
          <div>
            <label className="block text-sm font-medium mb-1.5 text-foreground">Nama Panggilan</label>
            <input 
              {...register('name')} 
              placeholder="Cth: Motor Harian, Mobil Istri"
              className="w-full bg-background border border-input rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            />
            {errors.name && <p className="text-destructive text-xs mt-1">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">Merek</label>
              <input 
                {...register('brand')} 
                placeholder="Honda, Yamaha..."
                className="w-full bg-background border border-input rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
              {errors.brand && <p className="text-destructive text-xs mt-1">{errors.brand.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">Tipe/Model</label>
              <input 
                {...register('type')} 
                placeholder="Beat, Vario..."
                className="w-full bg-background border border-input rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
              {errors.type && <p className="text-destructive text-xs mt-1">{errors.type.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">Tahun</label>
              <input 
                type="number"
                {...register('year')} 
                className="w-full bg-background border border-input rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
              {errors.year && <p className="text-destructive text-xs mt-1">{errors.year.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5 text-foreground">Plat Nomor</label>
              <input 
                {...register('plateNumber')} 
                placeholder="B 1234 XYZ"
                className="w-full bg-background border border-input rounded-lg px-3 py-2 text-foreground uppercase focus:outline-none focus:ring-2 focus:ring-primary"
              />
              {errors.plateNumber && <p className="text-destructive text-xs mt-1">{errors.plateNumber.message}</p>}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5 text-foreground">Odometer Saat Ini (km)</label>
            <input 
              type="number"
              {...register('currentOdometer')} 
              className="w-full bg-background border border-input rounded-lg px-3 py-2 text-foreground font-mono text-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-xs text-muted-foreground mt-1">Cek angka di speedometer kendaraan Anda</p>
            {errors.currentOdometer && <p className="text-destructive text-xs mt-1">{errors.currentOdometer.message}</p>}
          </div>

          <button 
            type="submit" 
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 rounded-xl font-bold mt-4 hover:bg-primary/90 transition-transform active:scale-[0.98] disabled:opacity-70 disabled:active:scale-100"
          >
            {isSubmitting ? 'Menyimpan...' : <><Save size={18} /> Simpan Kendaraan</>}
          </button>
        </form>
      </div>
    </Layout>
  );
}
