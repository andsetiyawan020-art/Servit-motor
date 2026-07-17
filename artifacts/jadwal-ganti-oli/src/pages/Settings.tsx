import { useState, useEffect, useCallback } from 'react';
import { Layout } from '../components/Layout';
import { useSettings } from '../hooks/useSettings';
import { storage } from '../lib/storage';
import {
  Moon, Sun, Download, Upload, Trash2, Bell, Info, AlertTriangle,
  Navigation, MapPin, Battery, Shield, ShieldCheck, ExternalLink, Smartphone,
  CheckCircle2, XCircle, HelpCircle,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import * as Dialog from '@radix-ui/react-dialog';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { cn } from '../lib/utils';
import {
  checkLocationPermission,
  requestLocationPermission,
  requestBackgroundLocationPermission,
  consumeBackgroundPermissionAwaiting,
  markBackgroundPermissionGranted,
  clearBackgroundPermissionGranted,
  openAppSettings,
} from '../lib/gps';
import type { LocationPermissionState } from '../lib/gps';

const isNative = () => Capacitor.isNativePlatform();

// ─── Notification permission helpers ─────────────────────────────────────────

type NotificationPermState = 'granted' | 'denied' | 'prompt' | 'undetermined';

async function checkNotificationPermission(): Promise<NotificationPermState> {
  if (isNative()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      if (status.display === 'prompt' || status.display === 'prompt-with-rationale') return 'prompt';
      return 'undetermined';
    } catch { return 'undetermined'; }
  } else {
    if (!('Notification' in window)) return 'denied';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'prompt';
  }
}

/**
 * Request notification permission.
 * On native: uses LocalNotifications (POST_NOTIFICATIONS on Android 13+).
 * On web: uses browser Notification API.
 * If already denied (requires Settings), opens App Settings and returns 'needs_settings'.
 */
async function requestNotificationPermission(): Promise<'granted' | 'denied' | 'needs_settings'> {
  if (isNative()) {
    try {
      const current = await LocalNotifications.checkPermissions();
      if (current.display === 'denied') {
        // Already denied — must go to App Settings
        await openAppSettings();
        return 'needs_settings';
      }
      const result = await LocalNotifications.requestPermissions();
      if (result.display === 'granted') return 'granted';
      // Android can return 'denied' without showing Settings; open settings if so
      if (result.display === 'denied') {
        await openAppSettings();
        return 'needs_settings';
      }
      return 'denied';
    } catch { return 'denied'; }
  } else {
    if (!('Notification' in window)) return 'denied';
    const result = await Notification.requestPermission();
    return result === 'granted' ? 'granted' : 'denied';
  }
}

// ─── Toggle helper ────────────────────────────────────────────────────────────

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn('relative inline-flex items-center', disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')}>
      <input
        type="checkbox"
        className="sr-only peer"
        checked={checked}
        onChange={e => !disabled && onChange(e.target.checked)}
        disabled={disabled}
      />
      <div className="w-11 h-6 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary" />
    </label>
  );
}

// ─── Permission status badge ──────────────────────────────────────────────────

function PermBadge({ state }: { state: 'granted' | 'partial' | 'denied' | 'unknown' }) {
  if (state === 'granted') return (
    <span className="flex items-center gap-1 text-xs text-emerald-400 font-medium">
      <CheckCircle2 size={13} /> Diizinkan
    </span>
  );
  if (state === 'partial') return (
    <span className="flex items-center gap-1 text-xs text-amber-400 font-medium">
      <Shield size={13} /> Hanya Saat Digunakan
    </span>
  );
  if (state === 'denied') return (
    <span className="flex items-center gap-1 text-xs text-destructive font-medium">
      <XCircle size={13} /> Ditolak
    </span>
  );
  return (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <HelpCircle size={13} /> Belum Diminta
    </span>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { settings, updateSettings } = useSettings();
  const [isResetOpen, setIsResetOpen] = useState(false);

  // Permission states
  const [locationPerm, setLocationPerm] = useState<LocationPermissionState>('undetermined');
  const [notifPerm, setNotifPerm] = useState<NotificationPermState>('undetermined');

  // Background location: show confirm dialog when user returns from App Settings
  const [bgConfirmOpen, setBgConfirmOpen] = useState(false);

  const refreshPerms = useCallback(async () => {
    const [loc, notif] = await Promise.all([
      checkLocationPermission(),
      checkNotificationPermission(),
    ]);
    setLocationPerm(loc);
    setNotifPerm(notif);
  }, []);

  // Check permissions on mount and when app returns to foreground
  useEffect(() => {
    refreshPerms();

    const handleVisible = async () => {
      if (document.visibilityState !== 'visible') return;

      // If we were waiting for the user to enable background location in Settings,
      // prompt them to confirm whether they granted "Allow all the time"
      if (consumeBackgroundPermissionAwaiting()) {
        setBgConfirmOpen(true);
      }

      refreshPerms();
    };

    document.addEventListener('visibilitychange', handleVisible);
    return () => document.removeEventListener('visibilitychange', handleVisible);
  }, [refreshPerms]);

  // ── Location permission request flow ──────────────────────────────────────

  const handleRequestLocation = async () => {
    await requestLocationPermission();
    // Always refresh — covers granted, denied, and needs_settings outcomes
    await refreshPerms();
  };

  const handleRequestBackground = async () => {
    // Guard: must have foreground first
    if (locationPerm === 'undetermined' || locationPerm === 'denied') {
      await handleRequestLocation();
      return;
    }
    await requestBackgroundLocationPermission();
    // visibilitychange will fire when user returns and set bgConfirmOpen = true
  };

  const handleBgConfirmYes = () => {
    markBackgroundPermissionGranted();
    setBgConfirmOpen(false);
    refreshPerms();
  };

  const handleBgConfirmNo = () => {
    clearBackgroundPermissionGranted();
    setBgConfirmOpen(false);
    refreshPerms();
  };

  // ── Notification permission request flow ──────────────────────────────────

  const handleNotificationToggle = async (checked: boolean) => {
    if (!checked) {
      updateSettings({ notificationsEnabled: false });
      return;
    }

    const result = await requestNotificationPermission();
    if (result === 'granted') {
      updateSettings({ notificationsEnabled: true });
      setNotifPerm('granted');
    } else if (result === 'needs_settings') {
      // Opened App Settings — when user returns, visibilitychange will refresh
      // Don't toggle on yet; wait for actual grant
    }
    // 'denied' — do nothing, keep toggle off
    await refreshPerms();
  };

  // ── Data handlers ─────────────────────────────────────────────────────────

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

  // ── Derived permission display values ─────────────────────────────────────

  const locBadge =
    locationPerm === 'background' ? 'granted'
    : locationPerm === 'foreground' ? 'partial'
    : locationPerm === 'denied' ? 'denied'
    : 'unknown';

  const bgLocBadge =
    locationPerm === 'background' ? 'granted'
    : locationPerm === 'foreground' ? 'denied'   // foreground-only = bg not granted
    : locationPerm === 'denied' ? 'denied'
    : 'unknown';

  const notifBadge =
    notifPerm === 'granted' ? 'granted'
    : notifPerm === 'denied' ? 'denied'
    : notifPerm === 'prompt' ? 'unknown'
    : 'unknown';

  return (
    <Layout title="Pengaturan">
      <div className="p-4 space-y-6 pb-24">

        {/* ── Tampilan ─────────────────────────────────────────────── */}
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

        {/* ── Status Izin ──────────────────────────────────────────── */}
        <section>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">
            Status Izin Aplikasi
          </h3>
          <div className="bg-card border rounded-xl overflow-hidden divide-y divide-border">

            {/* Location */}
            <div className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center gap-3">
                <MapPin size={18} className="text-primary flex-shrink-0" />
                <span className="text-sm font-medium">Lokasi</span>
              </div>
              <div className="flex items-center gap-2">
                <PermBadge state={locBadge} />
                {isNative() && (locationPerm === 'undetermined' || locationPerm === 'denied') && (
                  <button
                    onClick={handleRequestLocation}
                    className="text-xs bg-primary/10 text-primary px-2.5 py-1 rounded-lg font-medium"
                  >
                    Minta Izin
                  </button>
                )}
              </div>
            </div>

            {/* Background Location */}
            <div className="px-4 py-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Navigation size={18} className="text-primary flex-shrink-0" />
                  <span className="text-sm font-medium">Lokasi Latar Belakang</span>
                </div>
                <div className="flex items-center gap-2">
                  <PermBadge state={bgLocBadge} />
                  {isNative() && locationPerm === 'foreground' && (
                    <button
                      onClick={handleRequestBackground}
                      className="text-xs bg-primary/10 text-primary px-2.5 py-1 rounded-lg font-medium"
                    >
                      Aktifkan
                    </button>
                  )}
                  {isNative() && locationPerm === 'background' && (
                    <button
                      onClick={() => openAppSettings()}
                      className="flex items-center gap-1 text-xs bg-muted px-2.5 py-1 rounded-lg font-medium"
                    >
                      <ExternalLink size={11} /> Pengaturan
                    </button>
                  )}
                </div>
              </div>

              {/* Guide when foreground-only */}
              {isNative() && locationPerm === 'foreground' && (
                <div className="mt-2 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                  <p className="text-xs text-amber-300 font-medium mb-1">
                    Izin "Sepanjang Waktu" diperlukan untuk GPS latar belakang
                  </p>
                  <p className="text-xs text-amber-200/70 leading-relaxed">
                    Ketuk "Aktifkan" → Pengaturan Aplikasi → Izin → Lokasi → Izinkan Sepanjang Waktu
                  </p>
                </div>
              )}

              {/* Guide when no foreground yet */}
              {isNative() && (locationPerm === 'undetermined' || locationPerm === 'denied') && (
                <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
                  Izin lokasi biasa harus diberikan terlebih dahulu sebelum mengaktifkan lokasi latar belakang.
                </p>
              )}
            </div>

            {/* Notifications */}
            <div className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center gap-3">
                <Bell size={18} className="text-primary flex-shrink-0" />
                <span className="text-sm font-medium">Notifikasi</span>
              </div>
              <div className="flex items-center gap-2">
                <PermBadge state={notifBadge} />
                {isNative() && notifPerm !== 'granted' && (
                  <button
                    onClick={() => handleNotificationToggle(true)}
                    className="text-xs bg-primary/10 text-primary px-2.5 py-1 rounded-lg font-medium"
                  >
                    {notifPerm === 'denied' ? 'Buka Pengaturan' : 'Minta Izin'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ── GPS Latar Belakang ───────────────────────────────────── */}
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

        {/* ── Notifikasi ───────────────────────────────────────────── */}
        <section>
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 px-1">Notifikasi</h3>
          <div className="bg-card border rounded-xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b">
              <div className="flex items-center gap-3">
                <Bell size={20} className="text-primary" />
                <div>
                  <div className="font-medium">Izinkan Notifikasi</div>
                  {isNative() && notifPerm === 'denied' && (
                    <div className="text-xs text-destructive mt-0.5">
                      Ditolak — ketuk untuk buka Pengaturan
                    </div>
                  )}
                </div>
              </div>
              <Toggle
                checked={settings.notificationsEnabled && notifPerm === 'granted'}
                onChange={handleNotificationToggle}
              />
            </div>

            {settings.notificationsEnabled && notifPerm === 'granted' && (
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

        {/* ── Data Backup ──────────────────────────────────────────── */}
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
          <Info size={12} /> Jadwal Service v1.0.0
        </div>
      </div>

      {/* ── Background location confirm dialog ───────────────────── */}
      <Dialog.Root open={bgConfirmOpen} onOpenChange={setBgConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 animate-in fade-in" />
          <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card p-6 rounded-2xl w-[90%] max-w-sm z-50 shadow-2xl border">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 bg-primary/10 text-primary rounded-full flex items-center justify-center mb-4">
                <ShieldCheck size={24} />
              </div>
              <Dialog.Title className="text-base font-bold mb-2">Izin Lokasi Latar Belakang</Dialog.Title>
              <Dialog.Description className="text-sm text-muted-foreground mb-6 leading-relaxed">
                Apakah Anda sudah memilih <span className="font-semibold text-foreground">"Izinkan Sepanjang Waktu"</span> di halaman Pengaturan Aplikasi?
              </Dialog.Description>
              <div className="flex gap-3 w-full">
                <button
                  onClick={handleBgConfirmNo}
                  className="flex-1 py-2.5 rounded-lg border font-semibold hover:bg-muted text-sm"
                >
                  Belum
                </button>
                <button
                  onClick={handleBgConfirmYes}
                  className="flex-1 py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm"
                >
                  Sudah ✓
                </button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </Layout>
  );
}
