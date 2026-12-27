// ---------------------------------------------------------------------
// Admin portal: review payment proofs (verify/reject) and approve drivers.
// Access is gated by RequireAuth role="admin"; identity from the session.
// ---------------------------------------------------------------------
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminLayout from './AdminLayout';
import { adminNavFor } from './adminNavigation';
import Dashboard from './Dashboard';
import BookingsView from './BookingsViewV2';
import DriversView from './DriversViewV2';
import RestaurantOrders from './RestaurantOrders';
import FoodAdmin from './FoodAdmin';
import ShopAdmin from './ShopAdmin';
import ReportsView from './ReportsView';
import ErrorsView from './ErrorsView';
import AdminsView from './AdminsView';
import AccountsView from './AccountsViewV2';
import SettingsView from './SettingsView';

export default function AdminPage() {
  const [params, setParams] = useSearchParams();
  const wanted = params.get('tab');
  const tab = adminNavFor().some(item => item.id === wanted) ? wanted : 'overview';

  const filter = params.get('filter');
  function setTab(id, scope) {
    if (id === tab && !scope) return;
    const next = new URLSearchParams(params);
    if (id === 'overview') next.delete('tab');
    else next.set('tab', id);
    if (scope) next.set('filter', scope);
    else next.delete('filter');
    setParams(next);
    window.scrollTo(0, 0);
  }

  const [tick, setTick] = useState(0);

  return (
    <AdminLayout
      activeTab={tab}
      onTabChange={setTab}
      onRefresh={() => setTick((t) => t + 1)}
    >
      {tab === 'overview' && <Dashboard key={`o${tick}`} onNavigate={setTab} />}
      {tab === 'bookings' && <BookingsView scope={filter} setScope={value => setTab(tab, value)} key={`b${tick}`} />}
      {tab === 'drivers' && <DriversView scope={filter} setScope={value => setTab(tab, value)} key={`d${tick}`} />}
      {tab === 'restaurant' && <RestaurantOrders key={`ro${tick}`} />}
      {tab === 'food' && <FoodAdmin key={`f${tick}`} />}
      {tab === 'shop' && <ShopAdmin key={`s${tick}`} />}
      {tab === 'reports' && <ReportsView key={`r${tick}`} />}
      {tab === 'errors' && <ErrorsView key={`e${tick}`} />}
      {tab === 'admins' && <AdminsView key={`a${tick}`} />}
      {tab === 'accounts' && <AccountsView key={`ac${tick}`} />}
      {tab === 'settings' && <SettingsView key={`st${tick}`} />}
    </AdminLayout>
  );
}
