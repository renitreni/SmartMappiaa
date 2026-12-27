import {
  LayoutDashboard, ClipboardList, Users, ChefHat, UtensilsCrossed, ShoppingBag,
  AlertTriangle, BarChart3, ShieldCheck, SlidersHorizontal, IdCard,
} from 'lucide-react';

export const ADMIN_NAV = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'bookings', label: 'Bookings', icon: ClipboardList },
  { id: 'drivers', label: 'Drivers', icon: Users },
  { id: 'restaurant', label: 'Restaurant orders', icon: ChefHat },
  { id: 'food', label: 'Food delivery', icon: UtensilsCrossed },
  { id: 'shop', label: 'Shop', icon: ShoppingBag },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'errors', label: 'Errors', icon: AlertTriangle },
  { id: 'admins', label: 'Admins', icon: ShieldCheck },
  { id: 'accounts', label: 'Accounts', icon: IdCard },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
];

// Every tab is visible to every admin (the backend super-admin tier was
// removed); kept as a function so AdminPage's ?tab= validation has a stable
// API to call.
export function adminNavFor() {
  return ADMIN_NAV;
}

