// ---------------------------------------------------------------------
// Transaction Records hub: /transactions  (spec section 6)
// A complete, unified history of every Food Delivery order and Pick & Drop
// trip, with a 24/7-security assurance banner and one-tap PDF receipts for
// any completed transaction.
// ---------------------------------------------------------------------
import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  UtensilsCrossed,
  Plane,
  Download,
  ArrowRight,
  ReceiptText,
  RefreshCw,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/AuthProvider';
import {
  FOOD_ORDER_STATUS,
  BOOKING_STATUS,
  fmtSAR,
  foodStatusMeta,
  foodPaymentMeta,
  statusMeta,
  ridePaymentMeta,
} from '../lib/constants';
import { PortalShell, Card, Badge, Spinner, btnPrimary, btnGhost } from '../components/ui';
import { downloadFoodInvoice, downloadRideInvoice } from '../lib/invoice';
import { useDetails } from '../lib/records';
import Pager from '../components/Pager';
import StatusTabs from '../components/StatusTabs';
import TransactionDialog from './TransactionDialog';
import { LOCALE, tr } from '../../lib/i18n.js';

const TABS = [
  { id: 'all', label: tr('All') },
  { id: 'food', label: tr('Food Delivery') },
  { id: 'ride', label: tr('Pick & Drop') },
];

function foodRow(o) {
  const s = foodStatusMeta(o.status);
  const p = foodPaymentMeta(o.payment_status);
  return {
    key: `food-${o.order_code}`,
    service: 'food',
    title: o.merchant_name || tr('Food order'),
    code: o.order_code,
    date: o.delivered_at || o.created_at,
    amount: o.total,
    statusLabel: s.label,
    statusTone: s.tone,
    payLabel: p.label,
    payTone: p.tone,
    completed: o.status === 'delivered',
    trackTo: `/food/track/${o.order_code}`,
    raw: o,
  };
}

function rideRow(b) {
  const s = statusMeta(b.booking_status);
  const p = ridePaymentMeta(b.payment_status, b.payment_method);
  return {
    key: `ride-${b.booking_code}`,
    service: 'ride',
    title: b.trip_type === 'airport_to_house' ? tr('Airport → Home transfer') : tr('Home → Airport transfer'),
    code: b.booking_code,
    date: b.pickup_datetime || b.created_at,
    // What the passenger actually paid (fare + VAT); pre-0025 bookings
    // have no total_amount and fall back to the bare fare.
    amount: b.total_amount ?? b.fare_amount,
    statusLabel: s.label,
    statusTone: s.tone,
    payLabel: p.label,
    payTone: p.tone,
    completed: b.booking_status === 'completed',
    trackTo: `/track/${b.booking_code}`,
    raw: b,
  };
}

// The buttons for a tab: food and rides have their own statuses. "All" adds
// only the ride statuses this customer really has, to keep the row short.
function statusesFor(tab, counts) {
  if (tab === 'ride') return BOOKING_STATUS;
  if (tab === 'food') return FOOD_ORDER_STATUS;
  const used = counts.filter((c) => c.service === 'ride').map((c) => [c.status, statusMeta(c.status)]);
  return { ...FOOD_ORDER_STATUS, ...Object.fromEntries(used) };
}

const START = { tab: 'all', status: 'all', page: 1 };

export default function TransactionsPage() {
  const navigate = useNavigate();
  const { profile, user } = useAuth();
  const customerName = profile?.fullName || user?.email || tr('Smart Mappia customer');

  const [{ tab, status, page }, setView] = useState(START);
  const [busy, setBusy] = useState(null); // code currently generating a PDF
  const [open, setOpen] = useState(null); // the record shown in the pop-up
  const top = useRef(null);

  const fetchPage = useCallback(() => api.transactions({
    service: tab, status: status === 'all' ? '' : status, page,
  }), [tab, status, page]);
  const { data, error, loading, retry: load } = useDetails(fetchPage);

  const rows = (data?.transactions || []).map(({ service, record }) => (
    service === 'ride' ? rideRow(record) : foodRow(record)));
  const counts = new Map();
  for (const c of data?.counts || []) counts.set(c.status, (counts.get(c.status) || 0) + c.total);
  const total = [...counts.values()].reduce((sum, n) => sum + n, 0);

  function turnTo(next) {
    setView({ tab, status, page: next });
    top.current?.scrollIntoView({ block: 'start' });
  }

  async function onDownload(row) {
    setBusy(row.code);
    try {
      if (row.service === 'ride') {
        downloadRideInvoice({ booking: row.raw, customerName });
      } else {
        // The list row lacks line items — fetch the full order for the receipt.
        const full = await api.foodOrder(row.code);
        downloadFoodInvoice({
          order: full.order,
          items: full.items,
          merchant: full.merchant,
          customerName,
          driverName: full.rider?.name,
        });
      }
    } catch {
      /* api layer surfaces the error toast */
    } finally {
      setBusy(null);
    }
  }

  return (
    <PortalShell
      title={tr('Transaction records')}
      subtitle={tr('Your orders, trips & receipts')}
      onBack={() => navigate('/home')}
      right={
        <button
          onClick={load}
          className="p-2 rounded-lg hover:bg-brand-surface cursor-pointer"
          title={tr('Refresh')}
        >
          <RefreshCw className="w-4 h-4 text-brand-grey" />
        </button>
      }
    >
      <div className="max-w-2xl mx-auto space-y-4">
        <Card className="p-4 flex items-start gap-3 bg-gradient-to-br from-green-50 to-white border-green-200">
          <div className="w-10 h-10 rounded-xl bg-green-100 text-green-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-black text-brand-black text-sm">{tr('Payments secured & monitored 24/7')}</p>
            <p className="text-xs text-brand-grey mt-0.5">
              {tr('Every transaction is encrypted, continuously monitored for fraud, and permanently recorded. Download a PDF receipt for any completed order or trip.')}
            </p>
          </div>
        </Card>

        <div ref={top} className="sm-seg scroll-mt-20" role="group" aria-label={tr('Service')}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setView({ ...START, tab: t.id })}
              className={`cursor-pointer ${tab === t.id ? 'is-on' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {data && total > 0 && (
          <StatusTabs statuses={statusesFor(tab, data.counts)} counts={counts} total={total}
            selected={status} onSelect={(id) => setView({ tab, status: id, page: 1 })} />
        )}

        {error && (
          <Card className="p-6 text-center">
            <p className="text-brand-dark font-bold mb-1">{tr('Could not load your transactions')}</p>
            <p className="text-sm text-brand-grey mb-4">{error}</p>
            <button type="button" onClick={load} className={btnPrimary}>
              <RefreshCw className="w-4 h-4" /> {tr('Try again')}
            </button>
          </Card>
        )}

        {!data && !error && (
          <div className="flex justify-center py-20">
            <Spinner className="!w-8 !h-8" />
          </div>
        )}

        {data && total > 0 && rows.length === 0 && (
          <p role="status" className="text-center text-sm text-brand-grey">
            {loading ? tr('Loading...') : tr('No orders match this status.')}{' '}
            <button type="button" className="font-bold underline cursor-pointer" onClick={() => setView({ ...START, tab })}>{tr('Show all')}</button>
          </p>
        )}

        {data && total === 0 && !loading && (
          <Card className="p-10 text-center">
            <ReceiptText className="w-10 h-10 text-brand-grey/40 mx-auto mb-3" />
            <p className="font-bold text-brand-dark">{tr('No transactions yet')}</p>
            <p className="text-sm text-brand-grey mt-1">
              {tr('Your transactions will appear here.')}
            </p>
          </Card>
        )}

        {rows.map((row) => {
          const Icon = row.service === 'food' ? UtensilsCrossed : Plane;
          return (
            <Card key={row.key} className={`p-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
              <button type="button" onClick={() => setOpen(row)} aria-haspopup="dialog"
                className="w-full flex items-center gap-3 text-start cursor-pointer rounded-lg hover:bg-brand-surface">
                <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-brand-orange/15 to-brand-red/10 text-brand-orange flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block font-black text-brand-black truncate">{row.title}</span>
                  <span className="block text-xs text-brand-grey font-mono break-all">{row.code}</span>
                </span>
                <span className="text-end shrink-0">
                  <span className="block font-black text-brand-orange tabular-nums">
                    {fmtSAR(row.amount)}
                  </span>
                  <span className="block text-[11px] text-brand-grey">
                    {row.date ? new Date(row.date).toLocaleDateString(LOCALE) : '—'}
                  </span>
                </span>
              </button>

              <div className="flex items-center gap-2 mt-3 flex-wrap">
                <Badge tone={row.statusTone}>{row.statusLabel}</Badge>
                <Badge tone={row.payTone}>{row.payLabel}</Badge>
                <div className="ms-auto flex gap-2">
                  {row.completed && (
                    <button
                      type="button"
                      onClick={() => onDownload(row)}
                      disabled={busy === row.code}
                      className={btnGhost + ' !py-2 !px-3.5 !text-xs'}
                    >
                      {busy === row.code ? (
                        <Spinner className="!w-4 !h-4" />
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" /> {tr('Receipt')}
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(row.trackTo)}
                    className={btnPrimary + ' !py-2 !px-3.5 !text-xs'}
                  >
                    {row.completed ? tr('View') : tr('Track')} <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          );
        })}

        {data && <Pager pagination={data.pagination} onPage={turnTo} busy={loading} />}
      </div>
      {open && <TransactionDialog row={open} onClose={() => setOpen(null)} />}
    </PortalShell>
  );
}
