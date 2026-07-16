import { useEffect, useState } from 'react';
import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceSchedules } from '../hooks/useServiceSchedules';
import { useTrips } from '../hooks/useTrips';
import { Link } from 'wouter';
import { Plus, Navigation, ChevronRight, Activity } from 'lucide-react';
import { VehicleCard } from '../components/VehicleCard';
import { formatKm, formatDate, cn } from '../lib/utils';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useGPS } from '../hooks/useGPS';
import { EmptyState } from '../components/EmptyState';
import { subDays, format } from 'date-fns';

export default function Dashboard() {
  const { vehicles, activeVehicle } = useVehicles();
  const { schedules } = useServiceSchedules(activeVehicle?.id);
  const { trips } = useTrips(activeVehicle?.id);
  const { isTracking, sessionDistance, toggleTracking } = useGPS(activeVehicle?.id || null);

  // Chart data: last 7 days
  const chartData = Array.from({ length: 7 }).map((_, i) => {
    const d = subDays(new Date(), 6 - i);
    const dateStr = format(d, 'yyyy-MM-dd');
    const trip = trips.find(t => t.date === dateStr);
    return {
      day: format(d, 'EE'),
      fullDate: dateStr,
      km: trip ? trip.distance : 0
    };
  });

  const todayTrip = trips.find(t => t.date === new Date().toISOString().split('T')[0]);
  const todayKm = todayTrip ? todayTrip.distance : 0;

  if (vehicles.length === 0) {
    return (
      <Layout>
        <EmptyState 
          icon={Activity}
          title="Belum Ada Kendaraan"
          description="Tambahkan kendaraan pertama Anda untuk mulai memantau jadwal servis."
          action={<Link href="/vehicles/new" className="bg-primary text-primary-foreground px-6 py-2.5 rounded-lg font-semibold inline-flex items-center gap-2"><Plus size={18}/> Tambah Kendaraan</Link>}
        />
      </Layout>
    );
  }

  // Quick summary of schedules
  const urgentSchedules = schedules.filter(s => {
    const odoDiff = (s.lastServiceOdometer + s.intervalKm) - (activeVehicle?.currentOdometer || 0);
    return s.isActive && odoDiff <= 500;
  });

  return (
    <Layout>
      <div className="p-4 space-y-6 pb-24">
        
        <section>
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Kendaraan Aktif</h2>
            <Link href="/vehicles" className="text-xs text-primary font-medium hover:underline flex items-center">Ganti <ChevronRight size={14}/></Link>
          </div>
          {activeVehicle && (
            <Link href={`/vehicles/${activeVehicle.id}`}>
              <VehicleCard vehicle={activeVehicle} schedules={schedules} isActive />
            </Link>
          )}
        </section>

        {urgentSchedules.length > 0 && (
          <section className="bg-destructive/10 border border-destructive/20 rounded-xl p-4">
            <h3 className="font-bold text-destructive flex items-center gap-2 mb-2">
              <Activity size={18} /> Perhatian!
            </h3>
            <p className="text-sm text-foreground mb-3">Ada {urgentSchedules.length} servis yang harus segera dilakukan.</p>
            <Link href={`/vehicles/${activeVehicle?.id}`} className="text-sm bg-destructive text-destructive-foreground px-4 py-2 rounded-lg font-medium inline-block">Lihat Detail</Link>
          </section>
        )}

        <section className="bg-card border rounded-xl p-4 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-semibold text-foreground">Penggunaan 7 Hari Terakhir</h2>
            <div className="text-right">
              <div className="text-xs text-muted-foreground">Hari Ini</div>
              <div className="font-bold text-primary">{formatKm(todayKm + sessionDistance)}</div>
            </div>
          </div>
          
          <div className="h-40 w-full mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorKm" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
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

        {/* Floating GPS Button */}
        <button
          onClick={toggleTracking}
          className={cn(
            "fixed bottom-24 right-4 p-4 rounded-full shadow-lg flex items-center justify-center z-40 transition-all duration-300",
            isTracking ? "bg-destructive text-white animate-pulse shadow-destructive/40" : "bg-primary text-white shadow-primary/40 hover:scale-105"
          )}
        >
          <Navigation size={24} fill={isTracking ? "currentColor" : "none"} />
        </button>
      </div>
    </Layout>
  );
}
