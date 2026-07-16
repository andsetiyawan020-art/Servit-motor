import { useState } from 'react';
import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useGPS } from '../hooks/useGPS';
import { storage } from '../lib/storage';
import { Navigation, Disc, History, Edit3 } from 'lucide-react';
import { formatKm } from '../lib/utils';
import { cn } from '../lib/utils';

export default function Odometer() {
  const { vehicles, activeVehicle, updateVehicle } = useVehicles();
  const { isTracking, sessionDistance, toggleTracking } = useGPS(activeVehicle?.id || null);
  
  const [isManualEdit, setIsManualEdit] = useState(false);
  const [manualKm, setManualKm] = useState(activeVehicle?.currentOdometer.toString() || '');

  const handleManualSave = () => {
    if (!activeVehicle) return;
    const km = parseInt(manualKm, 10);
    if (isNaN(km) || km < 0) return;
    
    updateVehicle(activeVehicle.id, { currentOdometer: km });
    setIsManualEdit(false);
  };

  if (!activeVehicle) {
    return <Layout title="Odometer"><div className="p-8 text-center text-muted-foreground">Belum ada kendaraan aktif.</div></Layout>;
  }

  const currentDisplay = activeVehicle.currentOdometer + (isTracking ? sessionDistance : 0);

  return (
    <Layout title="Odometer & GPS">
      <div className="p-4 space-y-6 flex flex-col h-full">
        
        {/* Main Display */}
        <div className="bg-card border rounded-2xl p-8 text-center shadow-sm relative overflow-hidden flex-none">
          <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none" />
          
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-2">Total Jarak Tempuh</h2>
          
          {isManualEdit ? (
            <div className="flex items-center justify-center gap-2 my-4 relative z-10">
              <input 
                type="number" 
                value={manualKm}
                onChange={(e) => setManualKm(e.target.value)}
                className="bg-background border text-2xl font-mono p-2 rounded-lg w-32 text-center"
                autoFocus
              />
              <button onClick={handleManualSave} className="bg-primary text-primary-foreground px-4 py-2.5 rounded-lg font-semibold">Simpan</button>
            </div>
          ) : (
            <div className="my-4 relative z-10 group">
              <div className="font-mono text-5xl font-black tracking-tighter text-foreground tabular-nums">
                {currentDisplay.toFixed(isTracking ? 1 : 0)}
              </div>
              <div className="text-lg text-muted-foreground mt-1 font-medium">kilometer</div>
              
              {!isTracking && (
                <button 
                  onClick={() => setIsManualEdit(true)}
                  className="absolute -right-2 -top-2 p-2 bg-muted rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Edit3 size={16} />
                </button>
              )}
            </div>
          )}

          <div className="inline-flex items-center gap-1.5 bg-muted px-3 py-1.5 rounded-full text-xs font-medium text-muted-foreground mt-2 relative z-10">
            <Disc size={12} className={cn(isTracking && "animate-spin text-primary")} />
            {isTracking ? "GPS Aktif" : "Odometer Tersimpan"}
          </div>
        </div>

        {/* GPS Control */}
        <div className="flex-none">
          <button
            onClick={toggleTracking}
            className={cn(
              "w-full flex items-center justify-center gap-3 py-4 rounded-2xl font-bold text-lg transition-all duration-300 relative overflow-hidden",
              isTracking 
                ? "bg-destructive text-destructive-foreground shadow-lg shadow-destructive/20" 
                : "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
            )}
          >
            {isTracking ? (
              <>
                <span className="absolute inset-0 bg-white/10 animate-pulse" />
                <div className="w-3 h-3 bg-white rounded-full animate-ping mr-2" />
                Hentikan Tracking GPS
              </>
            ) : (
              <>
                <Navigation size={22} />
                Mulai Tracking Perjalanan
              </>
            )}
          </button>
          
          <p className="text-center text-xs text-muted-foreground mt-3 px-4">
            Fitur GPS akan merekam jarak otomatis sambil aplikasi terbuka.
          </p>
        </div>

      </div>
    </Layout>
  );
}
