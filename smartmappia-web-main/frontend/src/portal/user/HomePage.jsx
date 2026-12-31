// ---------------------------------------------------------------------
// Signed-in user home: /home — the multi-service hub.
// Users land here after sign-in (not directly in Pick & Drop) and choose
// a service. Add new services here as the platform grows.
// ---------------------------------------------------------------------
import { Link } from 'react-router-dom';
import { Plane, UtensilsCrossed, ShoppingBag, ReceiptText, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/AuthProvider';
import { PortalShell, Card } from '../components/ui';
import { tr, isRTL } from '../../lib/i18n.js';

function QuickLink({ to, icon: Icon, title, subtitle }) {
  return (
    <Card className="p-4 flex items-center justify-between gap-3 hover:border-brand-orange transition-colors">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-brand-surface flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5 text-brand-grey" />
        </div>
        <div className="min-w-0">
          <p className="font-bold text-brand-dark text-sm">{title}</p>
          <p className="text-xs text-brand-grey truncate">{subtitle}</p>
        </div>
      </div>
      <Link to={to} className="text-sm font-bold text-brand-orange-deep shrink-0 flex items-center gap-1 rounded focus-visible:ring-2 focus-visible:ring-brand-orange">
        {isRTL ? 'فتح' : 'Open'} <ArrowRight className="w-4 h-4" />
      </Link>
    </Card>
  );
}

function ServiceCard({ to, icon: Icon, title, description, cta }) {
  return (
    <Link
      to={to}
      className="block bg-white border border-brand-border rounded-2xl p-6 hover:border-brand-orange hover:shadow-md transition-[border-color,box-shadow] group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2"
    >
      <div className="w-12 h-12 rounded-xl bg-brand-orange-deep text-white flex items-center justify-center mb-5">
        <Icon className="w-6 h-6" />
      </div>
      <p className="font-extrabold text-brand-black text-lg tracking-tight">{title}</p>
      <p className="text-sm text-brand-grey mt-1">{description}</p>
      <p className="text-sm font-bold text-brand-orange-deep mt-5 flex items-center gap-1.5">
        {cta} <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
      </p>
    </Link>
  );
}

export default function HomePage() {
  const { profile } = useAuth();
  const firstName = (profile?.fullName || '').split(' ')[0];

  return (
    <PortalShell wide title="Smart Mappia" subtitle={firstName ? tr('Welcome back, {firstName}', { firstName }) : tr('What do you need today?')}>
      <div className="w-full">
        <div className="mb-5">
          <h2 className="text-2xl font-extrabold text-brand-black tracking-tight">{tr('Choose a service')}</h2>
          <p className="text-sm text-brand-grey mt-1">{tr('Rides, meals and groceries, all in one account.')}</p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)] gap-4 lg:gap-6 items-start">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            <ServiceCard
              to="/book"
              icon={Plane}
              title={tr('Airport Pick & Drop')}
              description={tr('Book a ride to or from the airport with a verified driver.')}
              cta={tr('Book a ride')}
            />
            <ServiceCard
              to="/food"
              icon={UtensilsCrossed}
              title={tr('Food Delivery')}
              description={tr('Order from local restaurants, delivered to your door.')}
              cta={tr('Browse restaurants')}
            />
            <ServiceCard
              to="/shop"
              icon={ShoppingBag}
              title={tr('Shop & Groceries')}
              description={tr('Order groceries, essentials, and gifts from partner stores.')}
              cta={tr('Browse stores')}
            />
          </div>

          <div className="space-y-3">
            <QuickLink
              to="/transactions"
              icon={ShieldCheck}
              title={tr('Transaction records')}
              subtitle={tr('Secure history & PDF receipts for every order and trip')}
            />
            <QuickLink
              to="/food/orders"
              icon={ReceiptText}
              title={tr('My food orders')}
              subtitle={tr('Track live orders and reorder favorites')}
            />
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
