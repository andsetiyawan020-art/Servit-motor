import { useState } from 'react';
import { Layout } from '../components/Layout';
import { useSettings } from '../hooks/useSettings';
import { storage } from '../lib/storage';
import { Moon, Sun, Download, Upload, Trash2, Bell, Info, AlertTriangle } from 'lucide-react';
import { useTheme } from 'next-themes';
import * as Dialog from '@radix-ui/react-dialog';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { settings, updateSettings } = useSettings();
  const [isResetOpen, setIsResetOpen] = useState(false);

  const handleExport = () => {
    const dataStr = storage.exportAll();
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    const exportFileDefaultName = `jgo-backup-${new Date().toISOString().split('T')[0]}.json`;
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (storage.importAll(content)) {
        alert('Data berhasil diimpor!');
        window.location.reload();
      } else {
        alert('Gagal membaca file backup.');
      }
    };
    reader.readAsText(file);
  };

  const handleReset = () => {
    storage.clearAll();
    window.location.reload();
  };

  return (
    <Layout title="Pengaturan">
      <div className="p-4 space-y-6">
        
        <section>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">Tampilan</h3>
          <div className="bg-card border rounded-xl overflow-hidden">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                {theme === 'dark' ? <Moon size={20} className="text-primary"/> : <Sun size={20} className="text-primary"/>}
                <span className="font-medium">Mode Gelap</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  className="sr-only peer"
                  checked={theme === 'dark'}
                  onChange={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                />
                <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>
          </div>
        </section>

        <section>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">Notifikasi</h3>
          <div className="bg-card border rounded-xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b">
              <div className="flex items-center gap-3">
                <Bell size={20} className="text-primary"/>
                <span className="font-medium">Izinkan Notifikasi</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  className="sr-only peer"
                  checked={settings.notificationsEnabled}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    if (checked) {
                      const ok = await Notification.requestPermission();
                      if (ok === 'granted') updateSettings({ notificationsEnabled: true });
                    } else {
                      updateSettings({ notificationsEnabled: false });
                    }
                  }}
                />
                <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>
            
            {settings.notificationsEnabled && (
              <div className="p-4 bg-muted/20">
                <p className="text-xs text-muted-foreground mb-4">Atur kapan aplikasi harus memperingatkan Anda sebelum jadwal tercapai.</p>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span>Batas Jarak (Merah)</span>
                      <span className="font-mono">{settings.urgentThresholdKm} km</span>
                    </div>
                    <input type="range" min="100" max="1000" step="100" className="w-full accent-primary" 
                      value={settings.urgentThresholdKm} onChange={(e) => updateSettings({ urgentThresholdKm: parseInt(e.target.value) })} />
                  </div>
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span>Batas Hari (Merah)</span>
                      <span className="font-mono">{settings.urgentThresholdDays} hari</span>
                    </div>
                    <input type="range" min="3" max="30" step="1" className="w-full accent-primary" 
                      value={settings.urgentThresholdDays} onChange={(e) => updateSettings({ urgentThresholdDays: parseInt(e.target.value) })} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        <section>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">Data Backup</h3>
          <div className="bg-card border rounded-xl overflow-hidden divide-y divide-border">
            <button onClick={handleExport} className="w-full flex items-center justify-between p-4 hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-3">
                <Download size={20} className="text-muted-foreground"/>
                <div className="text-left">
                  <div className="font-medium">Export Data</div>
                  <div className="text-xs text-muted-foreground">Simpan backup ke file JSON</div>
                </div>
              </div>
            </button>
            
            <label className="w-full flex items-center justify-between p-4 hover:bg-muted/50 transition-colors cursor-pointer">
              <div className="flex items-center gap-3">
                <Upload size={20} className="text-muted-foreground"/>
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
                    <Trash2 size={20} className="text-destructive group-hover:text-destructive"/>
                    <div className="text-left">
                      <div className="font-medium text-destructive group-hover:text-destructive">Hapus Semua Data</div>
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
                      Tindakan ini akan menghapus semua kendaraan, jadwal, dan riwayat. Aplikasi akan di-reset sepenuhnya. Tidak dapat dibatalkan!
                    </Dialog.Description>
                    <div className="flex gap-3 w-full">
                      <Dialog.Close asChild>
                        <button className="flex-1 py-2.5 rounded-lg border font-semibold hover:bg-muted">Batal</button>
                      </Dialog.Close>
                      <button onClick={handleReset} className="flex-1 py-2.5 rounded-lg bg-destructive text-destructive-foreground font-semibold hover:bg-destructive/90">
                        Hapus Semua
                      </button>
                    </div>
                  </div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        </section>

        <div className="text-center mt-12 mb-6 text-xs text-muted-foreground flex items-center justify-center gap-1">
          <Info size={12} />
          Jadwal Ganti Oli v1.0.0
        </div>
      </div>
    </Layout>
  );
}
