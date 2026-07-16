import { useState } from 'react';
import { Layout } from '../components/Layout';
import { useSettings } from '../hooks/useSettings';
import { storage } from '../lib/storage';
import {
  Moon, Sun, Download, Upload, Trash2, Bell, Info, AlertTriangle,
  Navigation, MapPin, Battery, Shield, ShieldCheck, ExternalLink, Smartphone,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import * as Dialog from '@radix-ui/react-dialog';
import { Capacitor } from '@capacitor/core';
import { cn } from '../lib/utils';
import { checkLocationPermission, openAppSettings } from '../lib/gps';
import { useEffect } from 'react';
import type { LocationPermissionState } from '../lib/gps';

const isNative = () => Capacitor.isNativePlatform();

// ─── Toggle helper ────────────────────────────────────────────────────────────

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input
        type="checkbox"
        className="sr-only peer"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
      />
      <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
    </label>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { settings, updateSettings } = useSettings();
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [locationPerm, setLocationPerm] = useState<LocationPermissionState>('undetermined');

  useEffect(() => {
    checkLocationPermission().then(setLocationPerm);
    const handleVisible = () => {
      if (document.visibilityState === 'visible') checkLocationPermission().then(setLocationPerm);
    };
    document.addEventListener('visibilitychange', handleVisible);
    return () => document.removeEventListener('visibilitychange', handleVisible);
  }, []);

  const handleExport = () => {
    const dataStr = storage.exportAll();
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
    const a = document.createElement('a');
    a.href = dataUri;
    a.download = `jgo-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const content = ev.target?.result as string;
      if (storage.importAll(content)) { alert('Data berhasil diimpor!'); window.location.reload(); }
      else alert('Gagal membaca file backup.');
    };
    reader.readAsText(file);
  };

  const handleReset = () => { storage.clearAll(); window.location.reload(); };

  return (
    <Layout title="Pengaturan">
      <div className="p-4 space-y-6 pb-24">

        {/* ── Tampilan ────────────────────────────────────────────── */}
        <section>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">Tampilan</h3>
          <div className="bg-card border rounded-xl overflow-hidden">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                {theme === 'dark'
                  ? <Moon size={20} className="text-primary" />
                  : <Sun size={20} className="text-primary" />}
                <span className="font-medium">Mode Gelap</span>
              </div>
              <Toggle checked={theme === 'dark'} onChange={v => setTheme(v ? 'dark' : 'light')} />
            </div>
          </div>
        </section>

        {/* ── GPS Latar Belakang ──────────────────────────────────── */}
        <section>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">
            GPS Latar Belakang
          </h3>
          <div className="bg-card border rounded-xl overflow-hidden divide-y divide-border">

            {/* Toggle */}
            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <Navigation size={20} className="text-primary" />
                  <div>
                    <div className="font-medium">Tracking Latar Belakang</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {isNative()
                        ? 'GPS tetap berjalan saat layar mati'
                        : 'Hanya tersedia di aplikasi Android'}
                    </div>
                  </div>
                </div>
                <Toggle
                  checked={settings.backgroundTrackingEnabled}
                  onChange={v => updateSettings({ backgroundTrackingEnabled: v })}
                />
              </div>

              {/* Info panel */}
              {settings.backgroundTrackingEnabled && (
                <div className="bg-muted/40 rounded-xl p-3 space-y-2 text-xs text-muted-foreground leading-relaxed">
                  <div className="flex items-start gap-2">
                    <Smartphone size={13} className="text-primary mt-0.5 flex-shrink-0" />
                    <span>
                      <span className="text-foreground font-medium">Android: </span>
                      Menggunakan Foreground Service. Notifikasi permanen ditampilkan selama tracking aktif.
                      Odometer tetap berjalan saat layar mati.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Battery size={13} className="text-amber-400 mt-0.5 flex-shrink-0" />
                    <span>GPS latar belakang menggunakan daya baterai lebih besar. Nonaktifkan jika tidak dibutuhkan.</span>
                  </div>
                </div>
              )}
            </div>

            {/* Location permission status */}
            <div className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {locationPerm === 'background'
                    ? <ShieldCheck size={18} className="text-emerald-400" />
                    : locationPerm === 'foreground'
                    ? <Shield size={18} className="text-amber-400" />
                    : <MapPin size={18} className="text-muted-foreground" />}
                  <div>
                    <div className="font-medium text-sm">Izin Lokasi</div>
                    <div className={cn(
                      'text-xs mt-0.5',
                      locationPerm === 'background' ? 'text-emerald-400'
                      : locationPerm === 'foreground' ? 'text-amber-400'
                      : 'text-muted-foreground'
                    )}>
                      {locationPerm === 'background' ? 'Izinkan Sepanjang Waktu ✓'
                       : locationPerm === 'foreground' ? 'Hanya Saat Digunakan'
                       : locationPerm === 'denied' ? 'Ditolak'
                       : 'Belum diminta'}
                    </div>
                  </div>
                </div>
                {isNative() && locationPerm !== 'background' && (
                  <button
                    onClick={() => openAppSettings()}
                    className="flex items-center gap-1.5 text-xs bg-muted px-3 py-1.5 rounded-lg font-medium"
                  >
                    <ExternalLink size={12} /> Buka Pengaturan
                  </button>
                )}
              </div>

              {/* Background permission guide for native */}
              {isNative() && locationPerm === 'foreground' && settings.backgroundTrackingEnabled && (
                <div className="mt-3 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                  <p className="text-xs text-amber-300 font-medium mb-1">
                    Izin "Sepanjang Waktu" diperlukan untuk GPS latar belakang
                  </p>
                  <p className="text-xs text-amber-200/70 leading-relaxed">
                    Ketuk "Buka Pengaturan" → Izin → Lokasi → Izinkan Sepanjang Waktu
                  </p>
                </div>
              )}
            </div>

            {/* Android-specific notes */}
            {isNative() && (
              <div className="p-4 bg-muted/20">
                <p className="text-xs font-medium text-foreground mb-2">Cara kerja di Android:</p>
                <ul className="space-y-1.5 text-xs text-muted-foreground">
                  {[
                    'Tekan "Mulai Tracking" di halaman Odo/GPS',
                    'Foreground Service berjalan otomatis di latar belakang',
                    'Notifikasi permanen menampilkan kecepatan & jarak',
                    'Odometer diperbarui setiap ada pergerakan ≥ 5 km/jam',
                    'Tekan "Hentikan Tracking" untuk menghentikan',
                  ].map((s, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!isNative() && (
              <div className="p-4 bg-muted/20">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  <span className="font-medium text-foreground">Di browser (PWA): </span>
                  GPS hanya aktif selama halaman aplikasi terbuka. Background tracking
                  memerlukan aplikasi Android yang dibangun dengan Capacitor.
                  Lihat <code className="bg-muted px-1 rounded text-[10px]">android-build.md</code> untuk panduan build APK.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* ── Notifikasi ──────────────────────────────────────────── */}
        <section>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">Notifikasi</h3>
          <div className="bg-card border rounded-xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b">
              <div className="flex items-center gap-3">
                <Bell size={20} className="text-primary" />
                <span className="font-medium">Izinkan Notifikasi</span>
              </div>
              <Toggle
                checked={settings.notificationsEnabled}
                onChange={async checked => {
                  if (checked) {
                    const ok = await Notification.requestPermission();
                    if (ok === 'granted') updateSettings({ notificationsEnabled: true });
                  } else {
                    updateSettings({ notificationsEnabled: false });
                  }
                }}
              />
            </div>

            {settings.notificationsEnabled && (
              <div className="p-4 bg-muted/20 space-y-4">
                <p className="text-xs text-muted-foreground">
                  Atur kapan aplikasi memperingatkan Anda sebelum jadwal servis tercapai.
                </p>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span>Batas Jarak (Merah)</span>
                    <span className="font-mono">{settings.urgentThresholdKm} km</span>
                  </div>
                  <input type="range" min="100" max="1000" step="100" className="w-full accent-primary"
                    value={settings.urgentThresholdKm}
                    onChange={e => updateSettings({ urgentThresholdKm: parseInt(e.target.value) })} />
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span>Batas Hari (Merah)</span>
                    <span className="font-mono">{settings.urgentThresholdDays} hari</span>
                  </div>
                  <input type="range" min="3" max="30" step="1" className="w-full accent-primary"
                    value={settings.urgentThresholdDays}
                    onChange={e => updateSettings({ urgentThresholdDays: parseInt(e.target.value) })} />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ── Data Backup ─────────────────────────────────────────── */}
        <section>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">Data Backup</h3>
          <div className="bg-card border rounded-xl overflow-hidden divide-y divide-border">
            <button onClick={handleExport} className="w-full flex items-center justify-between p-4 hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-3">
                <Download size={20} className="text-muted-foreground" />
                <div className="text-left">
                  <div className="font-medium">Export Data</div>
                  <div className="text-xs text-muted-foreground">Simpan backup ke file JSON</div>
                </div>
              </div>
            </button>

            <label className="w-full flex items-center justify-between p-4 hover:bg-muted/50 transition-colors cursor-pointer">
              <div className="flex items-center gap-3">
                <Upload size={20} className="text-muted-foreground" />
                <div className="text-left">
                  <div className="font-medium">Import Data</div>
                  <div className="text-xs text-muted-foreground">Pulihkan dari file JSON</div>
                </div>
              </div>
              <input type="file" accept=".json" className="hidden" onChange={handleImport} />
            </label>

            <Dialog.Root open={isResetOpen} onOpenChange={setIsResetOpen}>
              <Dialog.Trigger asChild>
                <button className="w-full flex items-center justify-between p-4 hover:bg-destructive/10 transition-colors group">
                  <div className="flex items-center gap-3">
                    <Trash2 size={20} className="text-destructive" />
                    <div className="text-left">
                      <div className="font-medium text-destructive">Hapus Semua Data</div>
                      <div className="text-xs text-muted-foreground">Reset aplikasi ke awal</div>
                    </div>
                  </div>
                </button>
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 animate-in fade-in" />
                <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card p-6 rounded-2xl w-[90%] max-w-sm z-50 shadow-2xl border">
                  <div className="flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-destructive/10 text-destructive rounded-full flex items-center justify-center mb-4">
                      <AlertTriangle size={24} />
                    </div>
                    <Dialog.Title className="text-lg font-bold mb-2">Hapus SEMUA Data?</Dialog.Title>
                    <Dialog.Description className="text-sm text-muted-foreground mb-6">
                      Semua kendaraan, jadwal, dan riwayat akan dihapus. Tidak dapat dibatalkan!
                    </Dialog.Description>
                    <div className="flex gap-3 w-full">
                      <Dialog.Close asChild>
                        <button className="flex-1 py-2.5 rounded-lg border font-semibold hover:bg-muted">Batal</button>
                      </Dialog.Close>
                      <button onClick={handleReset} className="flex-1 py-2.5 rounded-lg bg-destructive text-destructive-foreground font-semibold">
                        Hapus Semua
                      </button>
                    </div>
                  </div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        </section>

        <div className="text-center mt-8 text-xs text-muted-foreground flex items-center justify-center gap-1">
          <Info size={12} /> Jadwal Ganti Oli v1.0.0
        </div>
      </div>
    </Layout>
  );
}
