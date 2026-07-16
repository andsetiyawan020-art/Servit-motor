import { useState } from 'react';
import { useRoute, Link, useLocation } from 'wouter';
import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save, Trash2, AlertTriangle } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';

const schema = z.object({
  name: z.string().min(1, 'Nama kendaraan wajib diisi'),
  brand: z.string().min(1, 'Merek wajib diisi'),
  type: z.string().min(1, 'Tipe wajib diisi'),
  year: z.coerce.number().min(1900, 'Tahun tidak valid').max(new Date().getFullYear() + 1),
  plateNumber: z.string().min(1, 'Plat nomor wajib diisi'),
  currentOdometer: z.coerce.number().min(0, 'Odometer tidak valid'),
});

type FormData = z.infer<typeof schema>;

export default function VehicleEdit() {
  const [match, params] = useRoute('/vehicles/:id/edit');
  const id = params?.id || '';
  const [, setLocation] = useLocation();
  
  const { vehicles, updateVehicle, deleteVehicle } = useVehicles();
  const vehicle = vehicles.find(v => v.id === id);
  const [isDeleting, setIsDeleting] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: vehicle ? {
      name: vehicle.name,
      brand: vehicle.brand,
      type: vehicle.type,
      year: vehicle.year,
      plateNumber: vehicle.plateNumber,
      currentOdometer: vehicle.currentOdometer
    } : {}
  });

  if (!vehicle) return <Layout><div className="p-8 text-center">Not found</div></Layout>;

  const onSubmit = (data: FormData) => {
    updateVehicle(id, data);
    setLocation(`/vehicles/${id}`);
  };

  const handleDelete = () => {
    deleteVehicle(id);
    setLocation('/vehicles');
  };

  return (
    <Layout title="Edit Kendaraan" action={
      <Link href={`/vehicles/${id}`} className="text-muted-foreground hover:text-foreground">Batal</Link>
    }>
      <div className="p-4 space-y-6">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 bg-card border rounded-xl p-5 shadow-sm">
          
          <div>
            <label className="block text-sm font-medium mb-1.5">Nama Panggilan</label>
            <input {...register('name')} className="w-full bg-background border rounded-lg px-3 py-2" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Merek</label>
              <input {...register('brand')} className="w-full bg-background border rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Tipe/Model</label>
              <input {...register('type')} className="w-full bg-background border rounded-lg px-3 py-2" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Tahun</label>
              <input type="number" {...register('year')} className="w-full bg-background border rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Plat Nomor</label>
              <input {...register('plateNumber')} className="w-full bg-background border rounded-lg px-3 py-2 uppercase" />
            </div>
          </div>

          <div className="p-3 bg-muted/50 rounded-lg border border-border/50">
            <label className="block text-sm font-medium mb-1.5 text-primary">Koreksi Odometer Manual</label>
            <input type="number" {...register('currentOdometer')} className="w-full bg-background border rounded-lg px-3 py-2 font-mono" />
          </div>

          <button type="submit" className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground py-3 rounded-xl font-bold">
            <Save size={18} /> Simpan Perubahan
          </button>
        </form>

        <Dialog.Root open={isDeleting} onOpenChange={setIsDeleting}>
          <Dialog.Trigger asChild>
            <button className="w-full flex items-center justify-center gap-2 bg-transparent text-destructive py-3 rounded-xl font-bold border border-destructive/30 hover:bg-destructive/5 transition-colors">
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
                    <button className="flex-1 py-2.5 rounded-lg border font-semibold hover:bg-muted">Batal</button>
                  </Dialog.Close>
                  <button onClick={handleDelete} className="flex-1 py-2.5 rounded-lg bg-destructive text-destructive-foreground font-semibold hover:bg-destructive/90">
                    Hapus
                  </button>
                </div>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

      </div>
    </Layout>
  );
}
