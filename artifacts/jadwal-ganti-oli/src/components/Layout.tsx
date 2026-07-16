import { ReactNode, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Home, CarFront, History, Settings, Navigation, Bell, Menu } from 'lucide-react';
import { cn } from '../lib/utils';
import { useVehicles } from '../hooks/useVehicles';
import { useServiceSchedules } from '../hooks/useServiceSchedules';
import { storage } from '../lib/storage';

export function Layout({ children, title, action }: { children: ReactNode; title?: string; action?: ReactNode }) {
  const [location] = useLocation();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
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

  // Swipe gesture for drawer
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const handleTouchStart = (e: React.TouchEvent) => setTouchStart(e.targetTouches[0].clientX);
  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const diff = e.targetTouches[0].clientX - touchStart;
    // Swipe from left edge (threshold 30px) to open (threshold 50px movement)
    if (diff > 50 && touchStart < 30) {
      setIsDrawerOpen(true);
      setTouchStart(null);
    }
  };

  return (
    <div
      className="flex flex-col h-[100dvh] w-full max-w-md mx-auto bg-background text-foreground overflow-hidden shadow-2xl relative"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
    >
      {/* Top Header */}
      <header className="h-16 flex-none flex items-center justify-between px-4 border-b border-border bg-card/80 backdrop-blur-md z-10 sticky top-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsDrawerOpen(true)}
            className="p-2 -ml-2 rounded-full hover:bg-muted transition-colors text-foreground"
            aria-label="Menu"
          >
            <Menu size={24} />
          </button>
          <h1 className="text-lg font-bold tracking-tight text-foreground truncate">
            {title || "Jadwal Service"}
          </h1>
        </div>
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

      {/* Navigation Drawer Overlay */}
      <div
        className={cn(
          "fixed inset-0 bg-black/60 z-40 transition-opacity duration-300 pointer-events-none",
          isDrawerOpen ? "opacity-100 pointer-events-auto" : "opacity-0"
        )}
        onClick={() => setIsDrawerOpen(false)}
      />

      {/* Navigation Drawer */}
      <aside className={cn(
        "fixed top-0 left-0 bottom-0 w-[280px] bg-card border-r border-border z-50 transform transition-transform duration-300 ease-out flex flex-col shadow-2xl",
        isDrawerOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        {/* Drawer Header */}
        <div className="p-6 border-b border-border bg-muted/30">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center p-2.5 shadow-lg shadow-primary/20">
              <img src="/favicon.svg" alt="Logo" className="w-full h-full brightness-0 invert" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground leading-tight">Jadwal Service</h2>
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-widest mt-0.5">Servit Motor</p>
            </div>
          </div>
        </div>

        {/* Drawer Menu */}
        <nav className="flex-1 py-4 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href} onClick={() => setIsDrawerOpen(false)}>
                <div className={cn(
                  "flex items-center gap-4 px-4 py-3 mx-3 rounded-xl transition-all duration-200 cursor-pointer group mb-1",
                  isActive
                    ? "bg-primary text-primary-foreground font-semibold shadow-md shadow-primary/20"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}>
                  <div className={cn(
                    "p-1 rounded-lg transition-transform group-hover:scale-110",
                    isActive ? "bg-white/20" : ""
                  )}>
                    <item.icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                  </div>
                  <span className="text-sm font-medium">{item.label}</span>
                </div>
              </Link>
            );
          })}
        </nav>

        {/* Drawer Footer */}
        <div className="p-6 border-t border-border/50">
           <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-[0.2em] mb-1">
             v1.0.0
           </div>
           <div className="text-xs text-muted-foreground/60">
             © 2024 Servit Motor App
           </div>
        </div>
      </aside>
    </div>
  );
}
