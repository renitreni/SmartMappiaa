import {
  LayoutDashboard, ClipboardList, Users, ChefHat, UtensilsCrossed, ShoppingBag,
  AlertTriangle, BarChart3, ShieldCheck, SlidersHorizontal, IdCard,
} from 'lucide-react';
import { tr } from '../../lib/i18n.js';

export const ADMIN_NAV = [
  { id: 'overview', label: tr('Overview'), icon: LayoutDashboard },
  { id: 'bookings', label: tr('Bookings'), icon: ClipboardList },
  { id: 'drivers', label: tr('Drivers'), icon: Users },
  { id: 'restaurant', label: tr('Restaurant orders'), icon: ChefHat },
  { id: 'food', label: tr('Food delivery'), icon: UtensilsCrossed },
  { id: 'shop', label: tr('Shop'), icon: ShoppingBag },
  { id: 'reports', label: tr('Reports'), icon: BarChart3 },
  { id: 'errors', label: tr('Errors'), icon: AlertTriangle },
  { id: 'admins', label: tr('Admins'), icon: ShieldCheck },
  { id: 'accounts', label: tr('Accounts'), icon: IdCard },
  { id: 'settings', label: tr('Settings'), icon: SlidersHorizontal },
];

// Every tab is visible to every admin (the backend super-admin tier was
// removed); kept as a function so AdminPage's ?tab= validation has a stable
// API to call.
export function adminNavFor() {
  return ADMIN_NAV;
}

