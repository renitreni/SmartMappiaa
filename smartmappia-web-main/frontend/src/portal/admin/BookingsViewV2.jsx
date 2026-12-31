// ---------------------------------------------------------------------
// Admin Bookings — payment review inbox with DataTable
// ---------------------------------------------------------------------
import { useCallback, useMemo, useState, useEffect } from 'react';
import {
  Check,
  X,
  ExternalLink,
  Bike,
  ArrowLeft,
  FileCheck,
  ClipboardList,
  CircleCheck,
  Hourglass,
  Inbox,
  MapPin,
  Flag,
  Wallet,
  Phone,
  CalendarClock,
  User,
  Image as ImageIcon,
  Banknote,
} from 'lucide-react';
import { api } from '../lib/api';
import { useBroadcast } from '../lib/useBroadcast';
import { realtimeEnabled } from '../lib/gatewayClient';
import { statusMeta, ridePaymentMeta } from '../lib/constants';
import { formatAddressDetail } from '../lib/address';
import { Card, Badge, Spinner } from '../components/ui';
import { DataTable, createColumn } from '../components/DataTable';
import { notifySuccess, notifyError } from '../lib/notify';
import { toCsv, downloadCsv } from '../lib/csv';
import { LOCALE, tr } from '../../lib/i18n.js';

const FILTERS = [
  { id: 'review', label: tr('Needs review'), short: tr('Review'), hint: tr('Receipts waiting on you'), icon: FileCheck },
  { id: 'active', label: tr('Active rides'), icon: ClipboardList },
  { id: 'all', label: tr('All'), short: tr('All'), hint: tr('Every ride request'), icon: ClipboardList },
  { id: 'verified', label: tr('Paid'), short: tr('Paid'), hint: tr('Payment already verified'), icon: CircleCheck },
  { id: 'pending', label: tr('Unpaid'), short: tr('Unpaid'), hint: tr('Passenger has not paid'), icon: Hourglass },
];

const EMPTY = {
  review: { title: tr('Nothing to review'), desc: tr('When a passenger uploads a payment receipt, it lands here for you to verify or reject.'), icon: FileCheck },
  active: { title: tr('No active rides'), icon: ClipboardList },
  all: { title: tr('No bookings yet'), desc: tr('Ride requests will show up here as soon as passengers start booking.'), icon: Inbox },
  verified: { title: tr('No paid bookings'), desc: tr('Bookings you verify will appear in this list.'), icon: CircleCheck },
  pending: { title: tr('No unpaid bookings'), desc: tr('Passengers who have not sent payment yet will appear here.'), icon: Hourglass },
};

const RIDE_STATUS_LABEL = {
  assigned: tr('Assigned'),
  accepted: tr('Accepted'),
  on_the_way: tr('On the way'),
  arrived: tr('Arrived at pickup'),
  started: tr('Trip started'),
  completed: tr('Completed'),
};

function timeAgo(iso) {
  if (!iso) return '—';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '—';
  const s = Math.round((Date.now() - then) / 1000);
  if (s < 45) return tr('Just now');
  if (s < 3600) return tr('{n}m ago', { n: Math.max(1, Math.floor(s / 60)) });
  if (s < 86400) return tr('{n}h ago', { n: Math.floor(s / 3600) });
  if (s < 86400 * 7) return tr('{n}d ago', { n: Math.floor(s / 86400) });
  return new Date(iso).toLocaleDateString(LOCALE);
}

function money(n) {
  const v = Number(n) || 0;
  return tr('SAR {amount}', { amount: v.toLocaleString(LOCALE, { minimumFractionDigits: v % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }) });
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]).join('').toUpperCase() || '?';
}

function EmptyState({ icon: Icon, title, desc, action }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-5 py-10 sm:px-6 sm:py-16">
      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-brand-warm text-brand-orange flex items-center justify-center mb-4">
        <Icon className="w-6 h-6 sm:w-7 sm:h-7" />
      </div>
      <p className="font-black text-brand-black">{title}</p>
      <p className="text-sm text-brand-grey mt-1.5 max-w-xs leading-relaxed">{desc}</p>
      {action}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, hint, accent }) {
  const accents = {
    amber: 'bg-amber-50 text-amber-700',
    green: 'bg-emerald-50 text-emerald-600',
    orange: 'bg-brand-orange/12 text-brand-orange',
  };
  return (
    <Card className="p-4 sm:p-5 min-w-0">
      <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${accents[accent]}`}>
        <Icon className="w-5 h-5" />
      </span>
      <p className="text-xs font-bold text-brand-grey mt-3">{label}</p>
      <p className="text-xl sm:text-2xl font-black text-brand-black tabular-nums mt-0.5">{value}</p>
      <p className="text-xs text-brand-grey mt-1">{hint}</p>
    </Card>
  );
}

function ProofThumb({ proof }) {
  if (!proof.downloadUrl) return null;
  const isImage = (proof.file_mime_type || '').startsWith('image');
  return (
    <a
      href={proof.downloadUrl}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-2 p-2 rounded-lg border border-brand-border hover:bg-brand-muted transition-colors"
    >
      {isImage ? (
        <img src={proof.downloadUrl} alt={tr('Proof')} className="w-16 h-16 rounded object-cover" />
      ) : (
        <ExternalLink className="w-5 h-5 text-brand-grey" />
      )}
      <span className="text-xs truncate max-w-[120px]">{proof.file_name}</span>
    </a>
  );
}

function DetailPanel({ detail, onClose, onVerify, onReject, busy }) {
  if (!detail) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
      <div role="dialog" aria-modal="true" aria-label={tr('Booking {booking_code}', { booking_code: detail.booking.booking_code })} className="flex flex-col w-full max-w-3xl max-h-[90dvh] bg-white rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between gap-3 p-4 border-b bg-white">
          <h3 className="min-w-0 text-base sm:text-lg font-semibold break-all">{tr('Booking {booking_code}', { booking_code: detail.booking.booking_code })}</h3>
          <button type="button" aria-label={tr('Close')} onClick={onClose} className="shrink-0 p-3 rounded-lg hover:bg-brand-muted"><X className="w-5 h-5" /></button>
        </div>
        <div className="min-h-0 flex-1 p-4 overflow-y-auto overscroll-contain">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><p className="text-xs text-brand-grey">{tr('Booking Code')}</p><p className="font-mono font-bold">{detail.booking.booking_code}</p></div>
            <div><p className="text-xs text-brand-grey">{tr('Type')}</p><p className="capitalize">{tr(detail.booking.trip_type)}</p></div>
            <div><p className="text-xs text-brand-grey">{tr('Passenger')}</p><p className="font-bold">{detail.booking.passenger_name}</p></div>
            <div><p className="text-xs text-brand-grey">{tr('Phone')}</p><p>{detail.booking.passenger_whatsapp}</p></div>
            <div className="sm:col-span-2"><p className="text-xs text-brand-grey">{tr('Pickup')}</p><p>{detail.booking.pickup_address}</p></div>
            <div className="sm:col-span-2"><p className="text-xs text-brand-grey">{tr('Dropoff')}</p><p>{detail.booking.dropoff_address}</p></div>
            <div><p className="text-xs text-brand-grey">{tr('Scheduled')}</p><p>{new Date(detail.booking.pickup_datetime).toLocaleString(LOCALE)}</p></div>
            <div><p className="text-xs text-brand-grey">{tr('Fare')}</p><p className="font-bold text-brand-orange">{money(detail.booking.fare_amount)}</p></div>
            <div><p className="text-xs text-brand-grey">{tr('Payment Method')}</p><p className="capitalize">{tr(detail.booking.payment_method)}</p></div>
            <div><p className="text-xs text-brand-grey">{tr('Payment Status')}</p><Badge tone={ridePaymentMeta(detail.booking.payment_status, detail.booking.payment_method)?.tone || 'grey'}>{ridePaymentMeta(detail.booking.payment_status, detail.booking.payment_method)?.label || detail.booking.payment_status}</Badge></div>
            <div><p className="text-xs text-brand-grey">{tr('Booking Status')}</p><Badge tone={statusMeta(detail.booking.booking_status)?.tone || 'grey'}>{statusMeta(detail.booking.booking_status)?.label || detail.booking.booking_status}</Badge></div>
          </div>
          
          <div className="mt-4 p-3 rounded-xl bg-brand-muted">
            <p className="font-bold mb-2">{tr('Driver Assignment')}</p>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-brand-orange/20 flex items-center justify-center">{initials(detail.driver?.full_name)}</div>
              <div>
                <p className="font-bold">{detail.driver?.full_name || tr('Unassigned')}</p>
                <p className="text-xs text-brand-grey">{detail.driver?.mobile_number || detail.driver?.whatsapp_number}</p>
              </div>
            </div>
          </div>

          {detail.proofs?.length > 0 && (
            <div className="mt-4">
              <p className="font-bold mb-2">{tr('Payment Proofs')}</p>
              <div className="space-y-2">
                {detail.proofs.map((proof) => (
                  <ProofThumb key={proof.id} proof={proof} />
                ))}
              </div>
            </div>
          )}

          {detail.booking.payment_method === 'cash' ? (
            <div className="mt-4 p-4 rounded-xl bg-brand-warm border border-brand-peach2 text-brand-rust text-sm font-bold flex items-center gap-2">
              <Banknote className="w-4 h-4" /> {tr('Cash booking — driver collects fare at pickup.')}
            </div>
          ) : detail.booking.payment_status !== 'verified' ? (
            <div className="flex gap-3 mt-4">
              <button onClick={() => onVerify(detail.booking.booking_code)} disabled={busy} className="flex-1 px-4 py-2 bg-brand-orange text-white rounded-lg font-bold disabled:opacity-50">
                {busy ? tr('Verifying...') : tr('Verify Payment')}
              </button>
              <button onClick={() => onReject(detail.booking.booking_code)} disabled={busy} className="flex-1 px-4 py-2 border border-red-300 text-red-600 rounded-lg font-bold hover:bg-red-50 disabled:opacity-50">
                {tr('Reject')}
              </button>
            </div>
          ) : (
            <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold flex items-center gap-2">
              <CircleCheck className="w-4 h-4" /> {tr('Payment verified — confirmed and open to drivers.')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterTabs({ active, onChange }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:-mx-5 sm:px-5 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 xl:mx-0 xl:px-0 flex-1 no-scrollbar">
      {FILTERS.map((filter) => (
        <button
          key={filter.id}
          type="button"
          onClick={() => onChange(filter.id)}
          className={`snap-start shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold border cursor-pointer ${active === filter.id ? 'bg-brand-black text-white border-brand-black' : 'bg-white text-brand-grey border-brand-border'}`}
        >
          <filter.icon className="w-4 h-4" />
          <span>{filter.label}</span>
        </button>
      ))}
    </div>
  );
}

export default function BookingsViewV2({ scope, setScope }) {
  const filter = FILTERS.some(item => item.id === scope) ? scope : 'review';
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(n => n + 1), []);
  useBroadcast('admin-bookings', { changed: refresh }, realtimeEnabled);

  useEffect(() => {
    let active = true;
    api.adminStats().then(res => {
      if (active) setStats({
        review: res.totals.needsReview,
        verified: res.paymentsByStatus.verified ?? 0,
        pending: res.totals.awaitingPayment,
        all: res.totals.bookings,
      });
    }).catch(() => { if (active) setStats(null); });
    return () => { active = false; };
  }, [revision]);

  const openDetail = useCallback(async (row) => {
    setBusy(true);
    try {
      const res = await api.adminDetail(row.booking_code);
      setDetail(res);
    } catch {
      notifyError(tr('Failed to load booking details'));
    } finally {
      setBusy(false);
    }
  }, []);

  // Build columns
  const columns = useMemo(() => [
    createColumn('booking_code', { header: tr('Code'), card: 'wide', width: '130px', sticky: 'left', className: 'font-mono' }),
    createColumn('passenger_name', { header: tr('Passenger'), card: 'title', width: '180px' }),
    createColumn('trip_type', { header: tr('Type'), width: '120px', render: v => <span className="capitalize">{tr(v)}</span> }),
    createColumn('pickup_datetime', { header: tr('Scheduled'), type: 'datetime', width: '160px' }),
    createColumn('fare_amount', { header: tr('Fare'), type: 'currency', width: '120px' }),
    createColumn('payment_method', { header: tr('Pay Method'), width: '120px', render: v => <span className="capitalize">{tr(v)}</span> }),
    createColumn('payment_status', {
      header: tr('Payment'),
      type: 'badge',
      width: '130px',
      badgeMap: {
        awaiting_proof: 'warning',
        proof_uploaded: 'warning',
        verified: 'success',
        rejected: 'danger',
        pending: 'warning',
        failed: 'danger',
        refunded: 'neutral',
      },
    }),
    createColumn('booking_status', {
      header: tr('Booking'),
      type: 'badge',
      width: '130px',
      badgeMap: {
        assigned: 'info',
        driver_assigned: 'info',
        driver_on_the_way: 'warning',
        arrived: 'warning',
        in_progress: 'warning',
        completed: 'success',
        cancelled: 'danger',
      },
    }),
    createColumn('driver_ride_status', { header: tr('Driver Status'), width: '140px', render: v => v ? RIDE_STATUS_LABEL[v] || v : '—' }),
    createColumn('created_at', { header: tr('Created'), type: 'date', format: 'relative', width: '130px' }),
    createColumn('actions', { header: tr('Actions'), type: 'actions', actions: [{ label: tr('View details'), icon: ExternalLink, onClick: (row) => openDetail(row) }] }),
  ], [openDetail]);

  const filterFields = useMemo(() => [
    { key: 'booking_status', label: tr('Booking Status'), filterType: 'select', options: [
      { value: '', label: tr('All') },
      { value: 'pending_payment', label: tr('Pending payment') },
      { value: 'confirmed', label: tr('Confirmed') },
      { value: 'driver_assigned', label: tr('Driver Assigned') },
      { value: 'driver_on_the_way', label: tr('On the Way') },
      { value: 'arrived', label: tr('Arrived') },
      { value: 'in_progress', label: tr('In Progress') },
      { value: 'completed', label: tr('Completed') },
      { value: 'cancelled', label: tr('Cancelled') },
    ]},
    { key: 'payment_status', label: tr('Payment Status'), filterType: 'select', options: [
      { value: '', label: tr('All') },
      { value: 'awaiting_proof', label: tr('Awaiting Proof') },
      { value: 'proof_uploaded', label: tr('Proof Uploaded') },
      { value: 'verified', label: tr('Verified') },
      { value: 'rejected', label: tr('Rejected') },
      { value: 'pending', label: tr('Pending') },
      { value: 'rejected', label: tr('Rejected') },
      { value: 'refunded', label: tr('Refunded') },
    ]},
  ], []);

  // Fetch function
  const fetchBookings = useCallback(async (params) => {
    const queryParams = { ...params };
    // Apply filter tab as status filter
    if (filter === 'active') {
      queryParams.filters = { ...queryParams.filters, active: true };
    } else if (filter === 'review') {
      queryParams.filters = { ...queryParams.filters, payment_status: 'proof_uploaded' };
    } else if (filter === 'verified') {
      queryParams.filters = { ...queryParams.filters, payment_status: 'verified' };
    } else if (filter === 'pending') {
      queryParams.filters = { ...queryParams.filters, payment_status: 'awaiting_proof' };
    }
    
    const res = await api.adminList(queryParams);
    return {
      data: res.data || [],
      pagination: res.pagination,
      sort: res.sort,
      filters: res.filters,
    };
  }, [filter]);

  const handleVerify = async (code) => {
    setBusy(true);
    try {
      await api.adminVerify(code);
      notifySuccess(tr('Payment verified'));
      setDetail(null);
      refresh();
    } catch {
      notifyError(tr('Failed to verify payment'));
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (code) => {
    setBusy(true);
    try {
      await api.adminReject(code, 'Rejected by admin');
      notifySuccess(tr('Payment rejected'));
      setDetail(null);
      refresh();
    } catch {
      notifyError(tr('Failed to reject payment'));
    } finally {
      setBusy(false);
    }
  };

  const counts = stats ?? { review: '\u2014', verified: '\u2014', pending: '\u2014', all: '\u2014' };

  return (
    <div className="space-y-4">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard icon={FileCheck} label={tr('Needs Review')} value={counts.review} hint={tr('Receipts waiting')} accent="amber" />
        <StatCard icon={ClipboardList} label={tr('All Bookings')} value={counts.all} hint={tr('Total requests')} accent="orange" />
        <StatCard icon={CircleCheck} label={tr('Paid')} value={counts.verified} hint={tr('Verified payments')} accent="green" />
        <StatCard icon={Hourglass} label={tr('Unpaid')} value={counts.pending} hint={tr('Awaiting payment')} accent="amber" />
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-3">
        <FilterTabs active={filter} onChange={setScope} />

      </div>

      {/* DataTable */}
      <DataTable
        columns={columns}
        key={filter}
        refreshKey={revision}
        fetchFn={fetchBookings}
        rowKey="booking_code"
        serverSide={true}
        initialPage={1}
        initialLimit={25}
        initialSortBy="created_at"
        initialSortOrder="desc"
        initialFilters={{}}
        showExport={true}
        exportFilename="bookings"
        filterFields={filter === 'all' || filter === 'active' ? filterFields : filterFields.slice(0, 1)}
        maxHeight="70vh"
        emptyMessage={EMPTY[filter].title}
        emptyIcon={EMPTY[filter].icon}
        onRowClick={openDetail}
      />

      {/* Detail Panel */}
      {detail && (
        <DetailPanel
          detail={detail}
          onClose={() => setDetail(null)}
          onVerify={handleVerify}
          onReject={handleReject}
          busy={busy}
        />
      )}
    </div>
  );
}
