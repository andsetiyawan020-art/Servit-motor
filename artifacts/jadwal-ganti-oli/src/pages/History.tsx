import { Layout } from '../components/Layout';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceHistory } from '../hooks/useServiceHistory';
import { useTrips } from '../hooks/useTrips';
import { useState } from 'react';
import { formatKm, formatDate, formatCurrency } from '../lib/utils';
import { SERVICE_LABELS, ServiceIcon } from '../lib/constants';

export default function History() {
  const { vehicles } = useVehicles();
  const [activeTab, setActiveTab] = useState<'service' | 'trips'>('service');
  const [filterVehicleId, setFilterVehicleId] = useState<string>('all');

  const { history } = useServiceHistory();
  const { trips } = useTrips();

  const filteredHistory = filterVehicleId === 'all' 
    ? history 
    : history.filter(h => h.vehicleId === filterVehicleId);

  const filteredTrips = filterVehicleId === 'all'
    ? trips
    : trips.filter(t => t.vehicleId === filterVehicleId);

  return (
    <Layout title="Riwayat">
      <div className="flex flex-col h-full">
        <div className="p-4 border-b border-border bg-card z-10 sticky top-0 flex gap-2">
          <select 
            className="flex-1 bg-background border border-input rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary appearance-none font-medium"
            value={filterVehicleId}
            onChange={e => setFilterVehicleId(e.target.value)}
          >
            <option value="all">Semua Kendaraan</option>
            {vehicles.map(v => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        </div>

        <div className="flex border-b border-border bg-card/50 sticky top-[73px] z-10 backdrop-blur-md">
          <button 
            className={`flex-1 py-3 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'service' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
            onClick={() => setActiveTab('service')}
          >
            Servis
          </button>
          <button 
            className={`flex-1 py-3 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'trips' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
            onClick={() => setActiveTab('trips')}
          >
            Perjalanan
          </button>
        </div>

        <div className="p-4 space-y-3">
          {activeTab === 'service' ? (
            filteredHistory.length === 0 ? (
              <div className="text-center p-8 text-muted-foreground">Belum ada riwayat servis.</div>
            ) : (
              filteredHistory.map(item => {
                const v = vehicles.find(v => v.id === item.vehicleId);
                return (
                  <div key={item.id} className="bg-card border rounded-xl p-4 shadow-sm flex gap-4">
                    <div className="mt-1 bg-muted p-2 rounded-lg text-muted-foreground self-start">
                      <ServiceIcon type={item.serviceType} size={18} />
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between items-start mb-1">
                        <h4 className="font-semibold text-foreground">
                          {item.serviceType === 'custom' ? item.customName : SERVICE_LABELS[item.serviceType]}
                        </h4>
                        <span className="text-xs font-mono bg-muted px-2 py-0.5 rounded text-muted-foreground">{formatKm(item.odometer)}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mb-2">{v?.name} • {formatDate(item.date)}</p>
                      {item.cost && <p className="text-sm font-semibold text-primary">{formatCurrency(item.cost)}</p>}
                    </div>
                  </div>
                );
              })
            )
          ) : (
            filteredTrips.length === 0 ? (
              <div className="text-center p-8 text-muted-foreground">Belum ada log perjalanan.</div>
            ) : (
              filteredTrips.map(trip => {
                const v = vehicles.find(v => v.id === trip.vehicleId);
                return (
                  <div key={trip.id} className="bg-card border rounded-xl p-4 shadow-sm flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold text-foreground">{formatDate(trip.date)}</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">{v?.name}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold font-mono text-primary">+{formatKm(trip.distance)}</div>
                      <div className="text-xs font-mono text-muted-foreground mt-1">
                        {trip.startOdometer.toFixed(0)} → {trip.endOdometer.toFixed(0)}
                      </div>
                    </div>
                  </div>
                );
              })
            )
          )}
        </div>
      </div>
    </Layout>
  );
}
