import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight, Car, ChevronRight, ClipboardList, FileCheck, Hourglass,
  UserCheck, UserPlus, Wallet, ChefHat, ShoppingBag, UtensilsCrossed, BarChart3,
} from 'lucide-react';
import { api } from '../lib/api';
import { useBroadcast } from '../lib/useBroadcast';
import { realtimeEnabled } from '../lib/gatewayClient';
import { statusMeta } from '../lib/constants';
import { Spinner } from '../components/ui';
import { LOCALE, tr } from '../../lib/i18n.js';

const STATUS_COLORS = {
  pending_payment: '#F59E0B',
  payment_under_review: '#FB923C',
  confirmed: '#B45309',
  driver_assigned: '#854D0E',
  driver_on_the_way: '#78350F',
  arrived: '#C2410C',
  in_progress: '#FACC15',
  completed: 'var(--color-brand-orange)',
  cancelled: 'var(--color-brand-red)',
};


function Breakdown({ segments, total, rate }) {
  let offset = 0;
  const stops = segments.map(({ value, color }) => {
    const start = offset;
    offset += total ? value * 100 / total : 0;
    return color + ' ' + start + '% ' + offset + '%';
  });
  return <div className="ac-breakdown">
    <div className="ac-ring" style={{ background: total && stops.length ? 'conic-gradient(' + stops.join(',') + ')' : 'var(--color-brand-muted)' }}>
      <div><strong>{total ? rate + '%' : '\u2014'}</strong>{tr('Completed')}</div>
    </div>
    <div className="ac-key">
      {segments.filter(item => item.value > 0).map(item => (
        <div key={item.key}><i style={{ background: item.color }} />{item.label}<b>{item.value.toLocaleString(LOCALE)}</b></div>
      ))}
      {!total && <p>{tr('No bookings yet')}</p>}
    </div>
  </div>;
}

function money(n) {
  const v = Number(n) || 0;
  return v.toLocaleString(LOCALE, { minimumFractionDigits: v % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
}

export default function Dashboard({ onNavigate }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => api.adminStats().then(data => {
    setStats(data);
    setError(null);
  }).catch(error => setError(error.message)).finally(() => setLoading(false)), []);

  useEffect(() => { load(); }, [load]);
  useBroadcast('admin-bookings', { changed: load }, realtimeEnabled);

  const segments = useMemo(() => {
    if (!stats?.bookingsByStatus) return [];
    return Object.entries(stats.bookingsByStatus)
      .sort((a, b) => b[1] - a[1])
      .map(([status, value]) => ({
        key: status,
        value,
        color: STATUS_COLORS[status] || '#947969',
        label: statusMeta(status).label,
      }));
  }, [stats]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-28 gap-3">
        <Spinner className="!w-9 !h-9" />
        <p className="text-sm font-medium text-brand-grey">{tr('Loading your dashboard…')}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="ac-panel" role="alert">{error} <button className="underline" onClick={load}>{tr('Retry')}</button></div>
    );
  }

  if (!stats) return null;

  const t = stats.totals;
  const d = stats.drivers;
  const completionRate = t.bookings > 0 ? Math.round((t.completed / t.bookings) * 100) : 0;

  const metrics = [
    [tr('Verified fares'), money(t.revenue), Wallet, 'reports', 'rust'],
    [tr('Total bookings'), t.bookings, ClipboardList, 'bookings', 'orange', 'all'],
    [tr('Active rides'), t.active, Car, 'bookings', 'red', 'active'],
    [tr('Approved drivers'), d.approved, UserCheck, 'drivers', 'charcoal', 'approved'],
  ];
  const reviews = [
    [tr('Payment proofs'), t.needsReview, FileCheck, 'bookings', 'orange'],
    [tr('Driver applications'), d.pending, UserPlus, 'drivers', 'red'],
    [tr('Unpaid bookings'), t.awaitingPayment, Hourglass, 'bookings', 'amber', 'pending'],
  ];
  const shortcuts = [
    [tr('Restaurant orders'), 'restaurant', ChefHat], [tr('Food delivery'), 'food', UtensilsCrossed],
    [tr('Shop'), 'shop', ShoppingBag], [tr('Reports'), 'reports', BarChart3],
  ];
  const trend = stats.revenueTrend || [];
  const peak = Math.max(1, ...trend.map(m => m.revenue));

  return <div className="ac-dashboard">
    <div className="ac-metrics">
      {metrics.map(([label, value, Icon, tab, tone, scope]) =>
        <button key={label} className={'ac-panel ac-metric ' + tone} onClick={() => onNavigate(tab, scope)}>
          <span><i><Icon size={18} /></i>{label}</span>
          <strong>{tab === 'reports'
            ? tr('{currency} {amount}', { currency: <small>{tr('SAR')}</small>, amount: value.toLocaleString(LOCALE) })
            : value.toLocaleString(LOCALE)}</strong>
          <ArrowUpRight size={17} />
        </button>)}
    </div>
    <div className="ac-columns">
      <section className="ac-panel">
        <h2>{tr('Booking status')} <button onClick={() => onNavigate('bookings', 'all')}>{tr('View all')} <ChevronRight size={15} /></button></h2>
        <Breakdown segments={segments} total={t.bookings} rate={completionRate} />
        <div className="ac-summary">
          {[[t.today, tr('Booked today')], [t.completed, tr('Completed')], [t.cancelled, tr('Cancelled')]].map(([count, label]) =>
            <div key={label}>{label}<strong>{count.toLocaleString(LOCALE)}</strong></div>)}
        </div>
      </section>
      <section className="ac-panel ac-review">
        <h2>{tr('Needs attention')} <span>{t.needsReview + d.pending + t.awaitingPayment}</span></h2>
        {reviews.map(([label, count, Icon, tab, tone, scope]) =>
          <button key={label} className={tone} onClick={() => onNavigate(tab, scope)}>
            <i><Icon size={19} /></i>{label}<b>{count.toLocaleString(LOCALE)}</b><ChevronRight size={16} />
          </button>)}
      </section>
    </div>
    <section className="ac-panel">
      <h2>{tr('Quick access')}</h2>
      <div className="ac-links">
        {shortcuts.map(([label, tab, Icon]) =>
          <button key={tab} onClick={() => onNavigate(tab)}><Icon size={19} />{label}<ArrowUpRight size={15} /></button>)}
      </div>
    </section>
    {trend.length > 0 && <section className="ac-panel">
      <h2>{tr('Monthly revenue (SAR)')}</h2>
      <div className="ac-trend">
        {trend.map(m => <div key={m.bucket}>{money(m.revenue)}
          <div style={{height: m.revenue / peak * 100}} />{m.label}</div>)}
      </div>
    </section>}
  </div>;
}
