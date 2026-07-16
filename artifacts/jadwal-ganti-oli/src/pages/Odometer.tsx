import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useGPS } from '../hooks/useGPS';
import { storage } from '../lib/storage';
import {
  Navigation,
  Disc,
  Edit3,
  MapPin,
  Shield,
  ShieldCheck,
  Settings,
  AlertTriangle,
  Info,
  ExternalLink,
  Gauge,
  Route,
  Bug,
  ChevronDown,
  ChevronUp,
  Zap,
  ZapOff,
  Clock,
} from 'lucide-react';
import { formatKm } from '../lib/utils';
import { cn } from '../lib/utils';
import { Capacitor } from '@capacitor/core';

const isNative = () => Capacitor.isNativePlatform();

// ─── GPS Status config ────────────────────────────────────────────────────────

type StatusConfig = {
  label: string;
  color: string;
  bg: string;
  border: string;
  dot: string;
  pulse: boolean;
};

const STATUS_CONFIG: Record<string, StatusConfig> = {
  inactive: {
    label: 'GPS Nonaktif',
    color: 'text-muted-foreground',
    bg: 'bg-muted/50',
    border: 'border-muted',
    dot: 'bg-muted-foreground',
    pulse: false,
  },
  waiting: {
    label: 'Menunggu Sinyal GPS',
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
    dot: 'bg-amber-400',
    pulse: true,
  },
  stopped: {
    label: 'Kendaraan Berhenti',
    color: 'text-sky-400',
    bg: 'bg-sky-500/10',
    border: 'border-sky-500/30',
    dot: 'bg-sky-400',
    pulse: false,
  },
  moving: {
    label: 'Kendaraan Bergerak',
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
    dot: 'bg-emerald-400',
    pulse: true,
  },
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function Odometer() {
  const { vehicles, activeVehicle, updateVehicle } = useVehicles();
  const {
    isTracking,
    permissionState,
    flow,
    trackingStatus,
    currentSpeed,
    sessionDistance,
    todayDistance,
    totalOdo,
    debugInfo,
    toggleTracking,
    confirmBackgroundPermission,
    skipBackgroundPermission,
  } = useGPS(activeVehicle?.id || null);

  const [isManualEdit, setIsManualEdit] = useState(false);
  const [manualKm, setManualKm] = useState(activeVehicle?.currentOdometer.toString() || '');
  const [debugOpen, setDebugOpen] = useState(false);

  const handleManualSave = () => {
    if (!activeVehicle) return;
    const km = parseInt(manualKm, 10);
    if (isNaN(km) || km < 0) return;
    updateVehicle(activeVehicle.id, { currentOdometer: km });
    setIsManualEdit(false);
  };

  if (!activeVehicle) {
    return (
      <Layout title="Odometer">
        <div className="p-8 text-center text-muted-foreground">
          Belum ada kendaraan aktif.
        </div>
      </Layout>
    );
  }

  // When tracking, use live totalOdo; otherwise use stored value
  const displayOdo = isTracking && totalOdo > 0 ? totalOdo : activeVehicle.currentOdometer;
  const statusCfg = STATUS_CONFIG[trackingStatus] ?? STATUS_CONFIG.inactive;

  return (
    <Layout title="Odometer & GPS">
      <div className="p-4 space-y-4 flex flex-col">

        {/* ── Odometer Display ───────────────────────────────────────── */}
        <div className="bg-card border rounded-2xl p-6 text-center shadow-sm relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none" />

          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-1 relative z-10">
            Total Odometer
          </h2>

          {isManualEdit ? (
            <div className="flex items-center justify-center gap-2 my-4 relative z-10">
              <input
                type="number"
                value={manualKm}
                onChange={(e) => setManualKm(e.target.value)}
                className="bg-background border text-2xl font-mono p-2 rounded-lg w-36 text-center"
                autoFocus
              />
              <button
                onClick={handleManualSave}
                className="bg-primary text-primary-foreground px-4 py-2.5 rounded-lg font-semibold"
              >
                Simpan
              </button>
            </div>
          ) : (
            <div className="my-3 relative z-10 group">
              <motion.div
                key={Math.floor(displayOdo)}
                initial={{ opacity: 0.7, y: -3 }}
                animate={{ opacity: 1, y: 0 }}
                className="font-mono text-5xl font-black tracking-tighter text-foreground tabular-nums"
              >
                {displayOdo.toFixed(isTracking ? 1 : 0)}
              </motion.div>
              <div className="text-base text-muted-foreground mt-0.5 font-medium">kilometer</div>

              {!isTracking && (
                <button
                  onClick={() => {
                    setManualKm(activeVehicle.currentOdometer.toString());
                    setIsManualEdit(true);
                  }}
                  className="absolute -right-2 -top-2 p-2 bg-muted rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Edit manual"
                >
                  <Edit3 size={16} />
                </button>
              )}
            </div>
          )}

          {/* GPS Status badge */}
          <div
            className={cn(
              'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border relative z-10 mt-1',
              statusCfg.bg, statusCfg.border, statusCfg.color
            )}
          >
            <span
              className={cn(
                'w-2 h-2 rounded-full flex-shrink-0',
                statusCfg.dot,
                statusCfg.pulse && 'animate-pulse'
              )}
            />
            {statusCfg.label}
          </div>
        </div>

        {/* ── Live Stats Row ─────────────────────────────────────────── */}
        {isTracking && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-3 gap-3"
          >
            {/* Speed */}
            <div className={cn(
              'bg-card border rounded-xl p-3 text-center',
              trackingStatus === 'moving' ? 'border-emerald-500/40' : 'border-border'
            )}>
              <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                <Gauge size={12} />
                <span className="text-[10px] font-medium uppercase tracking-wide">Kecepatan</span>
              </div>
              <div className={cn(
                'font-mono text-xl font-bold',
                trackingStatus === 'moving' ? 'text-emerald-400' : 'text-foreground'
              )}>
                {currentSpeed.toFixed(0)}
              </div>
              <div className="text-[10px] text-muted-foreground">km/jam</div>
            </div>

            {/* Today's distance */}
            <div className="bg-card border rounded-xl p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                <Route size={12} />
                <span className="text-[10px] font-medium uppercase tracking-wide">Hari Ini</span>
              </div>
              <div className="font-mono text-xl font-bold text-foreground">
                {todayDistance.toFixed(1)}
              </div>
              <div className="text-[10px] text-muted-foreground">km</div>
            </div>

            {/* Session distance */}
            <div className="bg-card border rounded-xl p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                <Navigation size={12} />
                <span className="text-[10px] font-medium uppercase tracking-wide">Sesi Ini</span>
              </div>
              <div className="font-mono text-xl font-bold text-foreground">
                {sessionDistance.toFixed(2)}
              </div>
              <div className="text-[10px] text-muted-foreground">km</div>
            </div>
          </motion.div>
        )}

        {/* ── Background Permission Guide ────────────────────────────── */}
        <AnimatePresence>
          {flow === 'show_background_guide' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <ShieldCheck size={18} className="text-amber-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-amber-300 text-sm mb-1">
                    Aktifkan Izin Lokasi Penuh
                  </p>
                  <p className="text-xs text-amber-200/80 leading-relaxed mb-3">
                    {isNative()
                      ? 'Untuk mencatat jarak saat aplikasi di latar belakang, ubah izin lokasi menjadi "Izinkan Sepanjang Waktu" di Pengaturan.'
                      : 'Di Android, agar GPS bisa berjalan di latar belakang, izinkan lokasi "Sepanjang Waktu" di Pengaturan Aplikasi.'}
                  </p>

                  <div className="space-y-1.5 mb-4">
                    {(isNative()
                      ? [
                          'Ketuk "Buka Pengaturan" di bawah',
                          'Pilih menu Izin (Permissions)',
                          'Pilih Lokasi',
                          'Pilih "Izinkan Sepanjang Waktu"',
                          'Kembali ke aplikasi',
                        ]
                      : [
                          'Buka Pengaturan Android',
                          'Pilih Aplikasi > Jadwal Ganti Oli',
                          'Pilih Izin > Lokasi',
                          'Pilih "Izinkan Sepanjang Waktu"',
                        ]
                    ).map((step, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-amber-100/70">
                        <div className="w-5 h-5 rounded-full bg-amber-500/30 flex items-center justify-center text-amber-300 font-bold flex-shrink-0 text-[10px]">
                          {i + 1}
                        </div>
                        {step}
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    {isNative() && (
                      <button
                        onClick={confirmBackgroundPermission}
                        className="flex items-center gap-1.5 bg-amber-500 text-black px-4 py-2 rounded-xl text-xs font-bold"
                      >
                        <ExternalLink size={13} />
                        Buka Pengaturan
                      </button>
                    )}
                    <button
                      onClick={skipBackgroundPermission}
                      className="flex items-center gap-1.5 bg-muted text-muted-foreground px-4 py-2 rounded-xl text-xs font-medium"
                    >
                      Lanjut Tanpa Latar Belakang
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Permission Denied ──────────────────────────────────────── */}
        <AnimatePresence>
          {flow === 'denied' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="bg-destructive/10 border border-destructive/30 rounded-2xl p-4"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle size={18} className="text-destructive mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-destructive text-sm mb-1">
                    Izin Lokasi Ditolak
                  </p>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-3">
                    Akses lokasi diblokir. Buka Pengaturan aplikasi dan ubah izin Lokasi
                    menjadi "Izinkan Saat Menggunakan Aplikasi" atau "Izinkan Sepanjang Waktu".
                  </p>
                  {isNative() && (
                    <button
                      onClick={confirmBackgroundPermission}
                      className="flex items-center gap-1.5 bg-muted px-3 py-1.5 rounded-lg text-xs font-medium"
                    >
                      <ExternalLink size={12} />
                      Buka Pengaturan
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Permission Badge ───────────────────────────────────────── */}
        {permissionState !== 'undetermined' && flow !== 'denied' && flow !== 'show_background_guide' && (
          <div className="flex items-center gap-2 px-1">
            {permissionState === 'background' ? (
              <>
                <ShieldCheck size={13} className="text-emerald-400" />
                <span className="text-xs text-emerald-400 font-medium">
                  Izin Lokasi: Sepanjang Waktu
                </span>
              </>
            ) : permissionState === 'foreground' ? (
              <>
                <Shield size={13} className="text-amber-400" />
                <span className="text-xs text-amber-400 font-medium">
                  Izin Lokasi: Hanya Saat Digunakan
                </span>
              </>
            ) : (
              <>
                <MapPin size={13} className="text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Lokasi belum diizinkan</span>
              </>
            )}
          </div>
        )}

        {/* ── GPS Toggle Button ──────────────────────────────────────── */}
        <div>
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={toggleTracking}
            disabled={flow === 'requesting'}
            className={cn(
              'w-full flex items-center justify-center gap-3 py-4 rounded-2xl font-bold text-lg transition-all duration-300 relative overflow-hidden disabled:opacity-60',
              isTracking
                ? 'bg-destructive text-destructive-foreground shadow-lg shadow-destructive/20'
                : 'bg-primary text-primary-foreground shadow-lg shadow-primary/20'
            )}
          >
            {flow === 'requesting' ? (
              <>
                <Disc size={20} className="animate-spin" />
                Meminta Izin Lokasi...
              </>
            ) : isTracking ? (
              <>
                <span className="absolute inset-0 bg-white/10 animate-pulse" />
                <div className="w-3 h-3 bg-white rounded-full animate-ping mr-1" />
                Hentikan Tracking GPS
              </>
            ) : (
              <>
                <Navigation size={22} />
                Mulai Tracking Perjalanan
              </>
            )}
          </motion.button>

          <p className="text-center text-xs text-muted-foreground mt-3 px-4 leading-relaxed">
            {isTracking
              ? trackingStatus === 'moving'
                ? `Merekam · kecepatan GPS ≥ 5 km/jam · simpan otomatis setiap pergerakan.`
                : trackingStatus === 'stopped'
                ? 'GPS aktif · kendaraan berhenti · odometer tidak bertambah.'
                : 'GPS aktif · menunggu sinyal yang cukup kuat (akurasi ≤ 20 m).'
              : permissionState === 'background'
              ? 'Izin lokasi penuh aktif. GPS dapat berjalan di latar belakang.'
              : 'Aktifkan GPS untuk merekam jarak otomatis. Izin lokasi diperlukan.'}
          </p>
        </div>

        {/* ── Manual Input Info ──────────────────────────────────────── */}
        {!isTracking && (
          <div className="bg-muted/40 rounded-xl p-3 flex items-center gap-2">
            <Info size={14} className="text-muted-foreground flex-shrink-0" />
            <p className="text-xs text-muted-foreground">
              GPS tidak tersedia? Ketuk angka odometer di atas untuk mengubah secara manual.
            </p>
          </div>
        )}

        {/* ── Debug Panel ────────────────────────────────────────────── */}
        {isTracking && (
          <div className="rounded-2xl border border-dashed border-muted overflow-hidden">
            <button
              onClick={() => setDebugOpen((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-xs text-muted-foreground hover:bg-muted/30 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Bug size={13} />
                <span className="font-medium">Mode Debug GPS</span>
              </div>
              {debugOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            <AnimatePresence>
              {debugOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="px-4 pb-4 space-y-2">
                    {debugInfo ? (
                      <>
                        {/* Status row */}
                        <div className={cn(
                          'flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-mono font-semibold',
                          debugInfo.status === 'moving'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : debugInfo.status === 'stopped'
                            ? 'bg-sky-500/15 text-sky-300'
                            : debugInfo.status === 'jump_ignored'
                            ? 'bg-red-500/15 text-red-400'
                            : debugInfo.status === 'accuracy_ignored'
                            ? 'bg-orange-500/15 text-orange-400'
                            : 'bg-amber-500/15 text-amber-300'
                        )}>
                          {debugInfo.status === 'moving' && <Zap size={12} />}
                          {debugInfo.status === 'stopped' && <ZapOff size={12} />}
                          {debugInfo.status === 'jump_ignored' && <AlertTriangle size={12} />}
                          {debugInfo.status === 'accuracy_ignored' && <AlertTriangle size={12} />}
                          {debugInfo.status === 'waiting' && <Clock size={12} />}
                          STATUS: {debugInfo.status.toUpperCase().replace('_', ' ')}
                        </div>

                        {/* Data grid */}
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { label: 'Latitude', value: debugInfo.lat.toFixed(6) + '°' },
                            { label: 'Longitude', value: debugInfo.lng.toFixed(6) + '°' },
                            {
                              label: 'Akurasi',
                              value: debugInfo.accuracy.toFixed(1) + ' m',
                              warn: debugInfo.accuracy > 20,
                            },
                            {
                              label: 'Kecepatan',
                              value: debugInfo.speed.toFixed(1) + ' km/j',
                              ok: debugInfo.speed >= 5,
                              warn: debugInfo.speed > 0 && debugInfo.speed < 5,
                            },
                            {
                              label: '+Jarak Tick',
                              value: (debugInfo.distanceAdded * 1000).toFixed(1) + ' m',
                              ok: debugInfo.distanceAdded > 0,
                            },
                            { label: 'Sesi', value: debugInfo.sessionDistance.toFixed(3) + ' km' },
                            { label: 'Hari Ini', value: debugInfo.todayDistance.toFixed(3) + ' km' },
                            { label: 'Odometer', value: debugInfo.totalOdo.toFixed(1) + ' km' },
                          ].map(({ label, value, warn, ok }) => (
                            <div
                              key={label}
                              className="bg-muted/40 rounded-lg px-3 py-2"
                            >
                              <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide mb-0.5">
                                {label}
                              </div>
                              <div className={cn(
                                'font-mono text-xs font-semibold',
                                ok ? 'text-emerald-400' : warn ? 'text-amber-400' : 'text-foreground'
                              )}>
                                {value}
                              </div>
                            </div>
                          ))}
                        </div>

                        <p className="text-[10px] text-muted-foreground/60 leading-relaxed">
                          Filter aktif: akurasi ≤ 20 m · kecepatan ≥ 5 km/jam · loncatan GPS &lt; 180 km/jam
                        </p>
                      </>
                    ) : (
                      <div className="text-xs text-muted-foreground py-2 text-center">
                        Menunggu data GPS pertama...
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

      </div>
    </Layout>
  );
}
