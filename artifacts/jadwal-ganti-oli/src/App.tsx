import { useEffect } from 'react';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import { ThemeProvider } from 'next-themes';
import { LocalNotifications } from '@capacitor/local-notifications';

import Dashboard from './pages/Dashboard';
import Vehicles from './pages/Vehicles';
import VehicleNew from './pages/VehicleNew';
import VehicleDetail from './pages/VehicleDetail';
import VehicleEdit from './pages/VehicleEdit';
import Odometer from './pages/Odometer';
import History from './pages/History';
import Settings from './pages/Settings';
import Reminders from './pages/Reminders';
import { storage } from './lib/storage';
import { notifications, isNative } from './lib/notifications';

/**
 * Inner component — rendered inside WouterRouter so useLocation works.
 * Handles the tap-on-notification → navigate-to-vehicle-page flow.
 */
function AppRoutes() {
  const [, navigate] = useLocation();

  // Android: when user taps a service notification, open the vehicle page
  useEffect(() => {
    if (!isNative()) return;

    let cleanup: (() => void) | undefined;

    LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      const vehicleId: string | undefined = event.notification?.extra?.vehicleId;
      if (vehicleId) navigate(`/vehicles/${vehicleId}`);
    }).then(handle => {
      cleanup = () => handle.remove();
    });

    return () => { cleanup?.(); };
  }, [navigate]);

  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/vehicles" component={Vehicles} />
      <Route path="/vehicles/new" component={VehicleNew} />
      <Route path="/vehicles/:id" component={VehicleDetail} />
      <Route path="/vehicles/:id/edit" component={VehicleEdit} />
      <Route path="/odometer" component={Odometer} />
      <Route path="/history" component={History} />
      <Route path="/settings" component={Settings} />
      <Route path="/reminders" component={Reminders} />
      <Route>
        <div className="p-8 text-center text-muted-foreground">Halaman tidak ditemukan.</div>
      </Route>
    </Switch>
  );
}

/**
 * Outer shell — sets up the notification sync loop that fires on every
 * storage-updated event (dispatched by storage.set* helpers).
 *
 * Kept outside WouterRouter so it doesn't re-register on navigation.
 */
function AppContent() {
  useEffect(() => {
    const sync = () => {
      notifications
        .syncServiceNotifications(
          storage.getVehicles(),
          storage.getSchedules(),
          storage.getSettings(),
        )
        .catch(console.error);
    };

    // Sync on mount (covers cold app open and foreground resume)
    sync();

    // Re-sync whenever any storage key changes (vehicle update, Catat Servis, etc.)
    window.addEventListener('storage-updated', sync);
    return () => window.removeEventListener('storage-updated', sync);
  }, []);

  return (
    <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <AppRoutes />
    </WouterRouter>
  );
}

function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <AppContent />
    </ThemeProvider>
  );
}

export default App;
