import { ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { Home, List, CarFront, History, Settings, Navigation, Bell } from 'lucide-react';
import { cn } from '../lib/utils';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceSchedules } from '../hooks/useServiceSchedules';
import { storage } from '../lib/storage';

export function Layout({ children, title, action }: { children: ReactNode; title?: string; action?: ReactNode }) {
  const [location] = useLocation();
  const { vehicles } = useVehicles();
  const { schedules } = useServiceSchedules();
  const settings = storage.getSettings();
  
  // check for urgent reminders
  let urgentCount = 0;
  if (vehicles.length > 0) {
    for (const v of vehicles) {
      const vSchedules = schedules.filter(s => s.vehicleId === v.id && s.isActive);
      for (const s of vSchedules) {
        const odoDiff = (s.lastServiceOdometer + s.intervalKm) - v.currentOdometer;
        if (odoDiff <= settings.urgentThresholdKm) urgentCount++;
      }
    }
  }

  const navItems = [
    { href: '/', icon: Home, label: 'Beranda' },
    { href: '/vehicles', icon: CarFront, label: 'Kendaraan' },
    { href: '/odometer', icon: Navigation, label: 'Odo / GPS' },
    { href: '/history', icon: History, label: 'Riwayat' },
    { href: '/settings', icon: Settings, label: 'Pengaturan' }
  ];

  return (
    <div className="flex flex-col h-[100dvh] w-full max-w-md mx-auto bg-background text-foreground overflow-hidden shadow-2xl relative">
      {/* Top Header */}
      <header className="h-16 flex-none flex items-center justify-between px-4 border-b border-border bg-card/80 backdrop-blur-md z-10 sticky top-0">
        <h1 className="text-lg font-bold tracking-tight text-foreground truncate">
          {title || "Jadwal Ganti Oli"}
        </h1>
        <div className="flex items-center gap-3">
          {action}
          <Link href="/reminders" className="relative p-2 rounded-full hover:bg-muted transition-colors">
            <Bell size={20} className="text-muted-foreground" />
            {urgentCount > 0 && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-destructive rounded-full animate-pulse ring-2 ring-background"></span>
            )}
          </Link>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto pb-6 relative z-0">
        {children}
      </main>

      {/* Bottom Nav */}
      <nav className="h-16 flex-none flex items-center justify-around border-t border-border bg-card/95 backdrop-blur-md px-2 z-20 pb-safe">
        {navItems.map((item) => {
          const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
          return (
            <Link key={item.href} href={item.href} className="w-16">
              <div className="flex flex-col items-center justify-center h-full gap-1 py-1 cursor-pointer">
                <div className={cn(
                  "p-1.5 rounded-xl transition-all duration-300",
                  isActive ? "bg-primary text-primary-foreground scale-110 shadow-sm" : "text-muted-foreground hover:bg-muted"
                )}>
                  <item.icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                </div>
                <span className={cn(
                  "text-[10px] font-medium transition-colors",
                  isActive ? "text-primary font-semibold" : "text-muted-foreground"
                )}>
                  {item.label}
                </span>
              </div>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
