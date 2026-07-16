import { useEffect } from 'react';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { ThemeProvider } from 'next-themes';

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

function AppContent() {
  // Init mock data on first load
  useEffect(() => {
    storage.initSeed();
  }, []);

  return (
    <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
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
