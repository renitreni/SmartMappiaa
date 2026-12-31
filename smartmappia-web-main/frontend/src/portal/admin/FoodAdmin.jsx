import PaymentProof from './PaymentProof';
// ---------------------------------------------------------------------
// Admin portal — Food Delivery tab (V2 using DataTable).
// ---------------------------------------------------------------------
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Store,
  ClipboardList,
  Wallet,
  Check,
  X,
  Bike,
  Pencil,
  Plus,
  Trash2,
  ShieldX,
  ShieldCheck,
  Eye,
  EyeOff,
  UtensilsCrossed,
  ChevronRight,
  Image as ImageIcon,
  UserPlus,
  UserCheck,
  Coins,
  Download,
  Clock,
  Search,
  Inbox,
  Sparkles,
  Banknote,
  Receipt,
  Undo2,
  AlertTriangle,
  CreditCard,
  User,
  Menu,
  Settings,
  DollarSign,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { api } from '../lib/api';
import { MAX_NAME_LENGTH } from '../lib/fieldValidation';
import { toCsv, downloadCsv } from '../lib/csv';
import { formatAddressDetail } from '../lib/address';
import { fmtSAR, foodStatusMeta, foodPaymentMeta } from '../lib/constants';
import { notifySuccess, notifyError, confirmAction } from '../lib/notify';
import { Card, Badge, Field, Spinner, btnPrimary, btnGhost, inputClass } from '../components/ui';
import SharedImageUploadField from '../components/ImageUploadField';
import { AssignDriverDialog } from './AdminActionDialog';
import DatePicker from '../../components/DatePicker';
import OwnerDetailsDialog from './OwnerDetailsDialog.jsx';
import MerchantOnboarding from './MerchantOnboarding.jsx';
import { businessRow } from './merchantOnboarding.js';
import { DataTable, createColumn } from '../components/DataTable';
import { LOCALE, tr } from '../../lib/i18n.js';


// Restaurant logo / menu photo upload. The shared field does the work; food
// only supplies its own signed-URL endpoint.
function ImageUploadField({ merchantId, kind, value, onChange }) {
  return (
    <SharedImageUploadField
      kind={kind}
      value={value}
      onChange={onChange}
      ready={!!merchantId}
      notReadyHint={tr('Save the restaurant first, then edit it to upload {value}.', { value: kind === 'logo' ? tr('a logo') : tr('a photo') })}
      getSignedUrl={(body) => api.adminFoodMerchantImageSignedUrl(merchantId, body)}
    />
  );
}

// Item category. The platform markup now comes from the net price (below),
// not from this bucket — item_type only falls back to a flat margin (SAR 5 /
// SAR 3) for items left WITHOUT a net price.
const ITEM_TYPES = [
  { value: 'meal_package', label: tr('Meal / package') },
  { value: 'drink_dessert_addon', label: tr('Drink / dessert / add-on') },
];

const NEXT_STATUS = {
  accepted: { status: 'preparing', label: tr('Start preparing') },
  preparing: { status: 'ready', label: tr('Mark ready') },
  ready: { status: 'out_for_delivery', label: tr('Out for delivery') },
  out_for_delivery: { status: 'delivered', label: tr('Mark delivered') },
};

function Stat({ label, value, accent = false, icon: Icon, hint, onClick }) {
  const inner = (
    <>
      {Icon && (
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${
          accent ? 'bg-brand-orange/12 text-brand-orange' : 'bg-brand-muted text-brand-dark'
        }`}>
          <Icon className="w-4 h-4" />
        </span>
      )}
      <p className="text-[11px] font-bold text-brand-grey uppercase tracking-wider">{label}</p>
      <p className={`text-lg sm:text-xl font-black tabular-nums mt-1 break-words ${accent ? 'text-brand-orange' : 'text-brand-black'}`}>
        {value}
      </p>
      {hint && <p className="text-[11px] text-brand-grey mt-1">{hint}</p>}
    </>
  );
  const cls = 'p-4 min-w-0 text-start w-full h-full';
  if (onClick) {
    return (
      <Card className="overflow-hidden min-w-0">
        <button type="button" onClick={onClick} className={`${cls} cursor-pointer hover:bg-brand-muted/40`}>
          {inner}
        </button>
      </Card>
    );
  }
  return <Card className={cls}>{inner}</Card>;
}

// --- Menu item form ---------------------------------------------------------
const EMPTY_ITEM = { name: '', description: '', price: '', net_price: '', item_type: 'meal_package', category_id: '', image_url: '', size_options: null };

// Drink sizes appear for drink/dessert add-ons and drink-like categories
// (tea, coffee, milkshakes, PAMATAY UHAW, etc.).
function isDrinkCategory(category) {
  return /drink|tea|coffee|milk|shake|smoothie|uhaw|juice|beverage/i.test(category?.name || '');
}

function canHaveSizes(itemType, category) {
  return itemType === 'drink_dessert_addon' || isDrinkCategory(category);
}

const DEFAULT_SIZE_ROWS = [
  { id: 'medium', label: tr('Medium'), price: '', enabled: true },
  { id: 'large', label: tr('Large'), price: '', enabled: true },
];

// Live markup preview for the item form: list price - net price.
function markupHint(price, netPrice) {
  if (netPrice === '' || netPrice == null) {
    return { text: tr('No net price — a flat SAR 5 / SAR 3 margin applies.'), tone: 'muted' };
  }
  const p = Number(price);
  const n = Number(netPrice);
  if (Number.isNaN(p) || Number.isNaN(n)) return { text: '—', tone: 'muted' };
  const diff = p - n;
  return { text: tr('Platform markup: {diff}', { diff: fmtSAR(diff) }), tone: diff >= 0 ? 'success' : 'destructive' };
}

// --- Credit badge -----------------------------------------------------------
function CreditBadge({ used, limit }) {
  const pct = limit > 0 ? Math.round((used / limit) * 100) : 0;
  const tone = pct >= 100 ? 'destructive' : pct >= 80 ? 'warning' : 'success';
  return (
    <Badge variant={tone} className="gap-1">
      {fmtSAR(used)} / {fmtSAR(limit)} ({pct}%)
    </Badge>
  );
}

// --- Status badge -----------------------------------------------------------
function StatusBadge({ status }) {
  const meta = foodStatusMeta[status] || { label: tr(status), tone: 'muted', icon: Inbox };
  return (
    <Badge variant={meta.tone} className="gap-1">
      {meta.icon && <meta.icon className="w-3 h-3" />}
      {meta.label}
    </Badge>
  );
}

// --- Payment badge ----------------------------------------------------------
function PaymentBadge({ status }) {
  const meta = foodPaymentMeta(status);
  return (
    <Badge variant={meta.tone} className="gap-1">
      {meta.icon && <meta.icon className="w-3 h-3" />}
      {meta.label}
    </Badge>
  );
}

function EmptyState({ icon: Icon, title, desc }) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-5 py-10 sm:py-16">
      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-brand-warm text-brand-orange flex items-center justify-center mb-4">
        <Icon className="w-6 h-6 sm:w-7 sm:h-7" />
      </div>
      <p className="font-black text-brand-black">{title}</p>
      <p className="text-sm text-brand-grey mt-1.5 max-w-xs leading-relaxed">{desc}</p>
    </div>
  );
}

// --- Settlement (date-range report) ----------------------------------------
function SettlementTab() {
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split('T')[0];
  });
  const [to, setTo] = useState(() => new Date().toISOString().split('T')[0]);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const range = [from, to, revision].join('/');
  const valid = from && to && from <= to;
  const loading = valid && result?.range !== range;
  const report = valid && !loading ? result?.data : null;
  useEffect(() => {
    if (!valid) return;
    let current = true;
    api.adminFoodSettlement(from, to)
      .then(data => { if (current) setResult({ range, data }); })
      .catch(() => { if (current) setResult({ range, data: null }); });
    return () => { current = false; };
  }, [from, to, range, valid]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            {tr('From')}
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass + ' w-40' } />
          </label>
          <label className="flex items-center gap-2 text-sm font-medium">
            {tr('To')}
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass + ' w-40' } />
          </label>
          <button onClick={() => setRevision(n => n + 1)} disabled={loading || !valid} className={btnPrimary}><RefreshCw className="w-4 h-4" /> {tr('Load')}</button>
        </div>
      </div>

      {!valid ? <p>{tr('Choose a valid date range.')}</p> : loading ? <Spinner /> : !report ?
        <p role="alert">{tr('Could not load settlement. Try loading again.')}</p> : <>
      <p>{tr('{length} orders', { length: report.rows.length })}</p>
      <Card>
        <div className="ac-fit overflow-x-auto">
          <table className="ac-rows w-full text-sm">
            <thead>
              <tr className="border-b border-brand-border bg-brand-surface/50">
                {['Code', 'Date', 'Restaurant', 'Status', 'Payment', 'Subtotal', 'Delivery', 'Driver Fee', 'Platform', 'VAT', 'Total', 'Method'].map((h) => (
                  <th key={h} className="p-3 text-start font-semibold text-brand-grey">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.rows.map((o) => (
                <tr key={o.orderCode} className="border-b border-brand-border/50 hover:bg-brand-surface/30">
                  <td data-label="Code" data-card="wide" className="p-3 font-mono">{o.orderCode}</td>
                  <td data-label="Date" className="p-3">{new Date(o.date).toLocaleDateString(LOCALE)}</td>
                  <td data-label="Restaurant" data-card="title" className="p-3">{o.merchant || '—'}</td>
                  <td data-label="Status" className="p-3"><StatusBadge status={o.status} /></td>
                  <td data-label="Payment" className="p-3"><PaymentBadge status={o.paymentStatus} /></td>
                  <td data-label="Subtotal" className="p-3 tabular-nums">{fmtSAR(o.subtotal)}</td>
                  <td data-label="Delivery" className="p-3 tabular-nums">{fmtSAR(o.deliveryFee)}</td>
                  <td data-label="Driver Fee" className="p-3 tabular-nums">{fmtSAR(o.driverFee)}</td>
                  <td data-label="Platform" className="p-3 tabular-nums">{fmtSAR(o.platformMarkup)}</td>
                  <td data-label="VAT" className="p-3 tabular-nums">{fmtSAR(o.vat)}</td>
                  <td data-label="Total" className="p-3 tabular-nums font-bold">{fmtSAR(o.total)}</td>
                  <td data-label="Method" className="p-3">{tr(o.paymentMethod)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: tr('Online Owed to Restaurant'), value: fmtSAR(report.totals.onlineOwedToRestaurant) },
          { label: tr('Online Markup Kept'), value: fmtSAR(report.totals.onlineMarkupKept) },
          { label: tr('Cash Collected by Rider'), value: fmtSAR(report.totals.cashCollectedByRider) },
          { label: tr('Cash Restaurant Payout'), value: fmtSAR(report.totals.cashRestaurantPayout) },
        ].map((s) => (
          <Stat key={s.label} label={s.label} value={s.value} icon={DollarSign} />
        ))}
      </div>
      </>}
    </div>
  );
}

// --- Main FoodAdmin Component -----------------------------------------------
export default function FoodAdmin() {
  const [activeTab, setActiveTab] = useState('restaurants');
  const [tick, setTick] = useState(0);
  const [scope, setScope] = useState('');
  function showList(tab, filter = '') {
    setScope(filter);
    setActiveTab(tab);
    setExpandedCode(null);
  }
  const [editingMerchant, setEditingMerchant] = useState(null);
  const [merchantForm, setMerchantForm] = useState({});
  const [merchantFormErrors, setMerchantFormErrors] = useState({});
  const [merchantFormBusy, setMerchantFormBusy] = useState(false);
  const [merchantLogoFile, setMerchantLogoFile] = useState(null);
  const [merchantMenuPhotoFile, setMerchantMenuPhotoFile] = useState(null);
  const [viewingMenu, setViewingMenu] = useState(null);
  const [viewingMenuItems, setViewingMenuItems] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState(EMPTY_ITEM);
  const [itemFormErrors, setItemFormErrors] = useState({});
  const [itemFormBusy, setItemFormBusy] = useState(false);
  const [itemImageFile, setItemImageFile] = useState(null);
  const [viewingOrder, setViewingOrder] = useState(null);
  const [editingOwner, setEditingOwner] = useState(null);
  const [onboarding, setOnboarding] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [expandedCode, setExpandedCode] = useState(null);
  const toggleOrder = useCallback(code => setExpandedCode(current => current === code ? null : code), []);
  const [overview, setOverview] = useState(null);
  useEffect(() => {
    let active = true;
    api.adminFoodOverview()
      .then(data => { if (active) setOverview(data); })
      .catch(() => { if (active) setOverview(null); });
    return () => { active = false; };
  }, [tick, activeTab]);

  // --- Restaurants DataTable ---
  const restaurantColumns = useMemo(() => [
    createColumn({ key: 'name', card: 'title', header: tr('Name'), cell: (r) => <strong>{r.name}</strong> }),
    createColumn({ key: 'cuisine_type', header: tr('Cuisine'), cell: (r) => r.cuisine_type || '—' }),
    createColumn({ key: 'status', header: tr('Status'), cell: (r) => (
      <Badge variant={r.status === 'suspended' ? 'destructive' : r.is_active ? 'success' : 'secondary'}>
        {r.status === 'suspended' ? tr('Suspended') : r.is_active ? tr('Active') : tr('Inactive')}
      </Badge>
    )}),
    createColumn({ key: 'credit', header: tr('Credit'), cell: (r) => (
      <CreditBadge used={Number(r.credit_used || 0)} limit={Number(r.credit_limit || 0)} />
    )}),
    createColumn({ key: 'orders_today', header: tr('Orders Today'), cell: (r) => r.orders_today ?? '\u2014' }),
    createColumn({ key: 'owner', card: 'wide', header: tr('Owner'), cell: (r) => r.owner ? (
      <div>
        {r.owner.full_name && <p className="font-medium">{r.owner.full_name}</p>}
        <p className="text-sm">{r.owner.email}</p>
        {r.canEditOwner === true && r.ownerId && (
          <button type="button" className="mt-1 text-xs font-bold text-brand-orange-deep hover:underline"
            onClick={event => { event.stopPropagation(); setEditingOwner(r); }}>
            {tr('Edit owner details')}
          </button>
        )}
      </div>
    ) : (
      <button className={btnGhost} onClick={() => setOnboarding({ business: r })}>{tr('Set up owner')}</button>
    )}),
    createColumn({ key: 'actions', header: tr('Actions'), cell: (r) => (
      <div className="flex gap-1">
        <button onClick={() => { setEditingMerchant(r); setMerchantForm({ name: r.name, cuisine_type: r.cuisine_type || '', description: r.description || '', address: r.address || '', street: r.street || '', building_number: r.building_number || '', lat: r.lat, lng: r.lng, is_active: r.is_active, is_featured: r.is_featured, badge: r.badge || '', credit_limit: r.credit_limit }); }} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={tr('Edit')}><Pencil className="w-3.5 h-3.5" /></button>
        <button onClick={async () => { if (await confirmAction({ title: r.status === 'suspended' ? tr('Reactivate Restaurant') : tr('Suspend Restaurant'), text: r.status === 'suspended' ? tr('Reactivate {name}?', { name: r.name }) : tr('Suspend {name}? They cannot accept new orders.', { name: r.name }), confirmText: r.status === 'suspended' ? tr('Reactivate') : tr('Suspend'), variant: r.status === 'suspended' ? 'default' : 'destructive' })) { setBusyId(r.id); try { await (r.status === 'suspended' ? api.adminFoodReactivate(r.id) : api.adminFoodSuspend(r.id, 'Suspended by admin')); notifySuccess(r.status === 'suspended' ? tr('Restaurant reactivated') : tr('Restaurant suspended')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === r.id} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={r.status === 'suspended' ? tr('Reactivate') : tr('Suspend')}>
          {r.status === 'suspended' ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldX className="w-3.5 h-3.5" />}
        </button>
        <button onClick={async () => { setViewingMenu(r); const menu = await api.adminFoodMerchantMenu(r.id); setViewingMenuItems(menu); }} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={tr('Menu')}><Menu className="w-3.5 h-3.5" /></button>
        <button onClick={() => setOnboarding({ business: r })} className={btnGhost + " !py-1.5 !px-2.5 !text-xs"} title={tr('Owner')} aria-label={tr('Manage owner')}><User className="w-3.5 h-3.5" /></button>
        <button onClick={async () => { if (await confirmAction({ title: tr('Replenish Credit'), text: tr('Add credit to {name}?', { name: r.name }), confirmText: tr('Replenish') })) { setBusyId(r.id); try { await api.adminFoodCredit(r.id, { amount: 300 }); notifySuccess(tr('Credit replenished')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={tr('Credit')}><Coins className="w-3.5 h-3.5" /></button>
      </div>
    )}),
  ], []);

  const fetchRestaurants = useCallback(async (params) => {
    const res = await api.adminFoodMerchants(params);
    return {
      data: (res.merchants || res.data || []).map(m => ({
        ...businessRow(m),
        orders_today: m.todayOrders ?? m.today_orders,
      })),
      pagination: res.pagination || { total: res.total || 0, totalPages: res.totalPages || 1, page: res.page || 1, limit: res.limit || 25 },
    };
  }, []);

  // --- Orders DataTable ---
  const orderColumns = useMemo(() => [
    createColumn({ key: 'details', card: 'action', header: tr('Order'), sortable: false, cell: o => (
      <button type="button" aria-expanded={expandedCode === o.order_code}
        className="font-bold underline" onClick={() => toggleOrder(o.order_code)}>
        {expandedCode === o.order_code ? tr('Hide') : tr('Details')}
      </button>
    ) }),
    createColumn({ key: 'orderCode', card: 'wide', header: tr('Code'), cell: (o) => <code className="font-mono text-xs">{o.order_code}</code> }),
    createColumn({ key: 'merchant', card: 'title', header: tr('Restaurant'), cell: (o) => o.merchant?.name || '—' }),
    createColumn({ key: 'customer', header: tr('Customer'), cell: (o) => o.customer?.name || '—' }),
    createColumn({ key: 'status', header: tr('Status'), cell: (o) => <StatusBadge status={o.status} /> }),
    createColumn({ key: 'paymentStatus', card: 'wide', header: tr('Payment'), cell: (o) => (
      <div className="flex flex-wrap items-center gap-2">
        {o.proofUrl ? <span className="text-xs font-bold text-amber-800">{tr('Proof submitted')}</span> : <PaymentBadge status={o.payment_status} />}
        <PaymentProof order={o} />
      </div>
    ) }),
    createColumn({ key: 'total', header: tr('Total'), cell: (o) => <span className="tabular-nums font-medium">{fmtSAR(o.total)}</span> }),
    createColumn({ key: 'driver', header: tr('Driver'), cell: (o) => o.driver?.name || '—' }),
    createColumn({ key: 'createdAt', header: tr('Created'), cell: (o) => new Date(o.created_at).toLocaleString(LOCALE) }),
  ], [expandedCode, toggleOrder]);

  const orderFilterFields = useMemo(() => [
    { key: 'status', label: tr('Status'), filterType: 'select', options: [
      { value: '', label: tr('All') },
      { value: 'pending', label: tr('Pending') },
      { value: 'accepted', label: tr('Accepted') },
      { value: 'preparing', label: tr('Preparing') },
      { value: 'ready', label: tr('Ready') },
      { value: 'out_for_delivery', label: tr('Out for delivery') },
      { value: 'delivered', label: tr('Delivered') },
      { value: 'cancelled', label: tr('Cancelled') },
      { value: 'rejected', label: tr('Rejected') },
    ]},
    { key: 'payment_status', label: tr('Payment'), filterType: 'select', options: [
      { value: '', label: tr('All') },
      { value: 'awaiting', label: tr('Awaiting') },
      { value: 'paid', label: tr('Paid') },
      { value: 'failed', label: tr('Failed') },
      { value: 'refunded', label: tr('Refunded') },
    ]},
  ], []);

  const fetchOrders = useCallback(async (params) => {
    const res = await api.adminFoodOrders(params);
    return {
      data: (res.orders || res.data || []).map(o => ({
        ...o,
        orderCode: o.orderCode ?? o.order_code,
        order_code: o.orderCode ?? o.order_code,
        payment_status: o.paymentStatus ?? o.payment_status,
        payment_method: o.paymentMethod ?? o.payment_method,
        stc_pay_screenshot_url: o.proofUrl ?? o.stc_pay_screenshot_url,
        created_at: o.createdAt ?? o.created_at,
        merchant: o.merchantName ? { name: o.merchantName } : o.merchants,
        customer: o.customer ?? { name: o.customerName, phone: o.customerMobile },
        driver: o.riderName ? { name: o.riderName } : o.driver,
      })),
      pagination: res.pagination || { total: res.total || 0, totalPages: res.totalPages || 1, page: res.page || 1, limit: res.limit || 25 },
    };
  }, []);

  // --- Refunds DataTable ---
  const refundColumns = useMemo(() => [
    createColumn({ key: 'orderCode', card: 'wide', header: tr('Code'), cell: (r) => <code className="font-mono text-xs">{r.orderCode}</code> }),
    createColumn({ key: 'merchant', card: 'title', header: tr('Restaurant'), cell: (r) => r.merchant || '—' }),
    createColumn({ key: 'customer', header: tr('Customer'), cell: (r) => r.customer || '—' }),
    createColumn({ key: 'total', header: tr('Amount'), cell: (r) => <span className="tabular-nums font-medium text-red-600">{fmtSAR(r.total)}</span> }),
    createColumn({ key: 'reason', card: 'wide', header: tr('Reason'), cell: (r) => r.reason || '—' }),
    createColumn({ key: 'cancelledBy', header: tr('Cancelled By'), cell: (r) => r.cancelledBy || '—' }),
    createColumn({ key: 'cancelledAt', header: tr('Date'), cell: (r) => r.cancelledAt ? new Date(r.cancelledAt).toLocaleString(LOCALE) : '—' }),
    createColumn({ key: 'actions', header: tr('Action'), cell: (r) => (
      <button onClick={async () => { if (await confirmAction({ title: tr('Process Refund'), text: tr('Refund {total} for order {orderCode}?', { total: fmtSAR(r.total), orderCode: r.orderCode }), confirmText: tr('Refund'), variant: 'destructive' })) { setBusyId(r.orderCode); try { await api.adminFoodRefund(r.orderCode); notifySuccess(tr('Refund processed')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === r.orderCode} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs text-red-600 hover:bg-red-50'} title={tr('Process Refund')}>
        <Undo2 className="w-3.5 h-3.5" />
      </button>
    )}),
  ], []);

  const fetchRefunds = useCallback(async (params) => {
    const res = await api.adminFoodRefunds(params);
    return {
      data: (res.data || res.refunds || []).map(r => ({
        ...r,
        orderCode: r.orderCode || r.order_code,
        merchant: r.merchant,
        customer: r.customer,
      })),
      pagination: res.pagination || { total: res.total || 0, totalPages: res.totalPages || 1, page: res.page || 1, limit: res.limit || 25 },
    };
  }, []);

  // --- Render Functions ---
  const renderRestaurantExpanded = (row) => (
    <div className="sm:p-4 sm:border-t border-brand-border sm:bg-brand-surface/30">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Credit Limit')}</p>
          <p className="font-bold">{fmtSAR(row.credit_limit)}</p>
        </div>
        <div>
          <p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Credit Used')}</p>
          <p className="font-bold text-red-600">{fmtSAR(row.credit_used)}</p>
        </div>
        <div>
          <p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Status')}</p>
          <p className="font-bold">{row.status || (row.is_active ? tr('Active') : tr('Inactive'))}</p>
        </div>
        <div>
          <p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Owner')}</p>
          <p className="font-bold">{row.owner?.full_name || row.owner?.email || '—'}</p>
        </div>
      </div>
      <div className="mt-3 pt-3 border-t border-brand-border">
        <p className="text-xs text-brand-grey uppercase tracking-wider mb-2">{tr('Address')}</p>
        <p className="text-sm">{formatAddressDetail(row.address, row.street, row.building_number, null, null, null)}</p>
      </div>
    </div>
  );

  const renderOrderExpanded = (row) => (
    <div className="sm:p-4 sm:border-t border-brand-border sm:bg-brand-surface/30 space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Order Code')}</p><p className="font-mono font-bold break-all">{row.order_code}</p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Status')}</p><p><StatusBadge status={row.status} /></p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Payment')}</p><p><PaymentBadge status={row.payment_status} /></p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Total')}</p><p className="font-bold">{fmtSAR(row.total)}</p></div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Customer')}</p><p>{row.customer?.name || '—'}</p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Phone')}</p><p>{row.customer?.phone || '—'}</p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Restaurant')}</p><p>{row.merchant?.name || '—'}</p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Driver')}</p><p>{row.driver?.name || tr('Unassigned')}</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        {/* STC Pay screenshot */}
        <PaymentProof order={row} />
        {/* Accept */}
        {row.status === 'pending' && (row.payment_method === 'cash' || row.payment_status === 'paid') && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Accept Order'), text: tr('Accept this order on behalf of the restaurant?'), confirmText: tr('Accept') })) { setBusyId(row.order_code); try { await api.adminFoodAcceptOrder(row.order_code); notifySuccess(tr('Order accepted')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnPrimary + ' !text-xs'}><Check className="w-3.5 h-3.5 me-1" /> {tr('Accept')}</button>
        )}
        {/* Reject */}
        {row.status === 'pending' && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Reject Order'), text: tr('Reject this order? The customer will be notified.'), confirmText: tr('Reject'), variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminFoodRejectOrder(row.order_code, 'Rejected by admin'); notifySuccess(tr('Order rejected')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><X className="w-3.5 h-3.5 me-1" /> {tr('Reject')}</button>
        )}
        {/* Verify Payment */}
        {row.payment_status === 'awaiting' && row.payment_method !== 'cash' && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Verify Payment'), text: tr('Mark payment as verified?'), confirmText: tr('Verify') })) { setBusyId(row.order_code); try { await api.adminFoodVerifyPayment(row.order_code); notifySuccess(tr('Payment verified')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnPrimary + ' !text-xs'}><ShieldCheck className="w-3.5 h-3.5 me-1" /> {tr('Verify')}</button>
        )}
        {/* Reject Payment */}
        {row.payment_status === 'awaiting' && row.payment_method !== 'cash' && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Reject Payment'), text: tr('Reject this payment proof?'), confirmText: tr('Reject'), variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminFoodRejectPayment(row.order_code, 'Rejected by admin'); notifySuccess(tr('Payment rejected')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><ShieldX className="w-3.5 h-3.5 me-1" /> {tr('Reject Payment')}</button>
        )}
        {/* Assign Driver */}
        {['accepted', 'preparing', 'ready'].includes(row.status) && !row.driver && (
          <button onClick={() => setViewingOrder(row)} className={btnGhost + ' !text-xs'}><Bike className="w-3.5 h-3.5 me-1" /> {tr('Assign Driver')}</button>
        )}
        {/* Advance Status */}
        {NEXT_STATUS[row.status] && (
          <button onClick={async () => { setBusyId(row.order_code); try { await api.adminFoodOrderStatus(row.order_code, NEXT_STATUS[row.status].status); notifySuccess(tr('Order status updated to {label}', { label: NEXT_STATUS[row.status].label })); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }} disabled={busyId === row.order_code} className={btnPrimary + ' !text-xs'}><ChevronRight className="w-3.5 h-3.5 me-1" /> {NEXT_STATUS[row.status].label}</button>
        )}
        {/* Cancel */}
        {['pending', 'accepted', 'preparing', 'ready'].includes(row.status) && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Cancel Order'), text: tr('Cancel this order? This will refund the customer if paid.'), confirmText: tr('Cancel'), variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminFoodCancelOrder(row.order_code, 'Cancelled by admin'); notifySuccess(tr('Order cancelled')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><Trash2 className="w-3.5 h-3.5 me-1" /> {tr('Cancel')}</button>
        )}
        {/* Refund */}
        {['cancelled', 'rejected'].includes(row.status) && row.payment_status === 'paid' && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Refund Order'), text: tr('Refund {total} to the customer?', { total: fmtSAR(row.total) }), confirmText: tr('Refund'), variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminFoodRefund(row.order_code); notifySuccess(tr('Refund processed')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><Undo2 className="w-3.5 h-3.5 me-1" /> {tr('Refund')}</button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Stats Row */}
      {viewingOrder && <AssignDriverDialog code={viewingOrder.order_code}
        assign={api.adminFoodAssignDriver} close={() => setViewingOrder(null)}
        saved={() => { setViewingOrder(null); setTick(n => n + 1); }} />}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" data-tick={tick}>
        <Stat label={tr('Restaurants')} value={overview?.merchants ?? "—"} icon={Store} />
        <Stat label={tr('Live Orders')} value={overview?.liveOrders ?? "—"} onClick={() => showList('orders', 'live')} accent icon={ClipboardList} />
        <Stat label={tr('Payments to Verify')} value={overview?.paymentsAwaitingReview ?? "—"} onClick={() => showList('orders', 'review')} icon={ShieldCheck} />
        <Stat label={tr('Refunds Owed')} onClick={() => showList('refunds')} value={overview?.refundsOwed ?? "—"} accent icon={Undo2} />
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:-mx-5 sm:px-5 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 xl:mx-0 xl:px-0 no-scrollbar">
        {[
          { id: 'restaurants', label: tr('Restaurants'), icon: Store },
          { id: 'orders', label: tr('Orders'), icon: ClipboardList },
          { id: 'refunds', label: tr('Refunds'), icon: Undo2 },
          { id: 'settlement', label: tr('Settlement'), icon: Receipt },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => showList(t.id)}
            className={`snap-start shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold border cursor-pointer ${activeTab === t.id ? 'bg-brand-black text-white border-brand-black' : 'bg-white text-brand-grey border-brand-border'}`}
          >
            <t.icon className="w-4 h-4" />
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'restaurants' && (
        <div className="flex justify-end">
          <button type="button" className={btnPrimary} onClick={() => setOnboarding({ business: null })}>{tr('Add restaurant')}</button>
        </div>
      )}
      {activeTab === 'restaurants' && (
        <DataTable
          key={`merchants-${tick}`}
          columns={restaurantColumns}
          fetchFn={fetchRestaurants}
          rowKey="id"
          serverSide={true}
          initialPage={1}
          initialLimit={25}
          initialSortBy="created_at"
          initialSortOrder="desc"
          initialFilters={{}}
          showExport={true}
          exportFilename="restaurants"
          maxHeight="70vh"
          emptyMessage={tr('No restaurants found')}
          emptyIcon={Store}
          expandable={true}
          renderExpanded={renderRestaurantExpanded}
        />
      )}

      {scope && <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-peach px-4 py-2">
        <strong>{{ live: tr('Live orders'), review: tr('Payments to verify'), outOfStock: tr('Out of stock') }[scope]}</strong>
        <button className={btnGhost} onClick={() => setScope('')}>{tr('Show all')}</button>
      </div>}
      {activeTab === 'orders' && (
        <DataTable
          key={`orders-${scope}-${tick}`}
          columns={orderColumns}
          expandedRows={new Set([expandedCode])}
          onToggleExpand={toggleOrder}
          onRowClick={row => toggleOrder(row.order_code)}
          fetchFn={fetchOrders}
          rowKey="order_code"
          serverSide={true}
          initialPage={1}
          initialLimit={25}
          initialSortBy="created_at"
          initialSortOrder="desc"
          initialFilters={scope ? { [scope]: true } : {}}
          showExport={true}
          exportFilename="food-orders"
          filterFields={orderFilterFields}
          maxHeight="70vh"
          emptyMessage={tr('No orders found')}
          emptyIcon={Inbox}
          expandable={true}
          renderExpanded={renderOrderExpanded}
        />
      )}

      {activeTab === 'refunds' && (
        <DataTable
          columns={refundColumns}
          refreshKey={tick}
          fetchFn={fetchRefunds}
          rowKey="orderCode"
          serverSide={true}
          initialPage={1}
          initialLimit={25}
          initialSortBy="cancelled_at"
          initialSortOrder="desc"
          initialFilters={{}}
          showExport={true}
          exportFilename="food-refunds"
          maxHeight="70vh"
          emptyMessage={tr('No refunds pending')}
          emptyIcon={Undo2}
        />
      )}

      {activeTab === 'settlement' && (
        <SettlementTab onRefresh={() => setTick(t => t + 1)} />
      )}

      {/* Merchant Edit Modal */}
      {editingMerchant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90dvh] overflow-auto bg-white rounded-2xl shadow-xl animate-in fade-in zoom-in-95">
            <div className="sticky top-0 bg-white border-b border-brand-border p-4 rounded-t-2xl flex items-center justify-between">
              <h2 className="text-lg font-semibold">{tr('Edit Restaurant')}</h2>
              <button type="button" aria-label={tr('Close')} onClick={() => setEditingMerchant(null)} className="p-3 rounded-lg hover:bg-brand-surface"><X className="w-5 h-5" /></button>
            </div>
            <form className="p-4 space-y-4" onSubmit={async (event) => {
              event.preventDefault();
              setMerchantFormBusy(true);
              try {
                // The restaurant PATCH rejects empty badge strings and credit_limit.
                const changes = { ...merchantForm, badge: merchantForm.badge || null };
                if (changes.credit_limit === editingMerchant.credit_limit) delete changes.credit_limit;
                await api.adminFoodUpdateMerchant(editingMerchant.id, changes);
                notifySuccess(tr('Restaurant updated'));
                setEditingMerchant(null);
                setTick(t => t + 1);
              } catch {
                // The API client displays the validation error.
              } finally {
                setMerchantFormBusy(false);
              }
            }}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={tr('Name')}><input value={merchantForm.name} onChange={(e) => setMerchantForm(f => ({ ...f, name: e.target.value }))} className={inputClass} required maxLength={MAX_NAME_LENGTH} /></Field>
                <Field label={tr('Cuisine Type')}><input value={merchantForm.cuisine_type} onChange={(e) => setMerchantForm(f => ({ ...f, cuisine_type: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Description')} colSpan={2}><textarea value={merchantForm.description} onChange={(e) => setMerchantForm(f => ({ ...f, description: e.target.value }))} className={inputClass} rows={3} /></Field>
                <Field label={tr('Address')} colSpan={2}><input value={merchantForm.address} onChange={(e) => setMerchantForm(f => ({ ...f, address: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Street')}><input value={merchantForm.street} onChange={(e) => setMerchantForm(f => ({ ...f, street: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Building #')}><input value={merchantForm.building_number} onChange={(e) => setMerchantForm(f => ({ ...f, building_number: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Latitude')}><input type="number" step="any" value={merchantForm.lat} onChange={(e) => setMerchantForm(f => ({ ...f, lat: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Longitude')}><input type="number" step="any" value={merchantForm.lng} onChange={(e) => setMerchantForm(f => ({ ...f, lng: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Credit Limit')}><input type="number" value={merchantForm.credit_limit} onChange={(e) => setMerchantForm(f => ({ ...f, credit_limit: Number(e.target.value) }))} className={inputClass} /></Field>
                <Field label={tr('Active')}><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={merchantForm.is_active} onChange={(e) => setMerchantForm(f => ({ ...f, is_active: e.target.checked }))} /> {tr('Yes')}</label></Field>
                <Field label={tr('Featured')}><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={merchantForm.is_featured} onChange={(e) => setMerchantForm(f => ({ ...f, is_featured: e.target.checked }))} /> {tr('Yes')}</label></Field>
                <Field label={tr('Badge')}><input value={merchantForm.badge} onChange={(e) => setMerchantForm(f => ({ ...f, badge: e.target.value }))} className={inputClass} placeholder={tr('e.g. Popular, New')} /></Field>
              </div>
              <div className="pt-4 border-t border-brand-border flex justify-end gap-2">
                <button type="button" onClick={() => setEditingMerchant(null)} className={btnGhost}>{tr('Cancel')}</button>
                <button type="submit" disabled={merchantFormBusy} className={btnPrimary}><Spinner className="w-4 h-4" /> {tr('Save')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Menu View Modal */}
      {viewingMenu && viewingMenuItems && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-4xl max-h-[90dvh] overflow-auto bg-white rounded-2xl shadow-xl animate-in fade-in zoom-in-95">
            <div className="sticky top-0 bg-white border-b border-brand-border p-4 rounded-t-2xl flex items-center justify-between">
              <h2 className="text-lg font-semibold">{tr('Menu for {name}', { name: viewingMenu.name })}</h2>
              <button onClick={() => { setViewingMenu(null); setViewingMenuItems(null); }} className="p-2 rounded-lg hover:bg-brand-surface"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 space-y-4">
              {(viewingMenuItems.categories || []).map((cat) => (
                <div key={cat.id} className="border border-brand-border rounded-xl overflow-hidden">
                  <div className="p-3 bg-brand-surface/50 font-semibold flex items-center justify-between">{cat.name} <span className="text-sm font-normal text-brand-grey">{tr('{length} items', { length: cat.items?.length || 0 })}</span></div>
                  <div className="divide-y divide-brand-border">
                    {(cat.items || []).map((item) => (
                      <div key={item.id} className="p-3 flex items-center gap-3 hover:bg-brand-surface/30">
                        <div className="flex-1 min-w-0"><p dir="auto" className="font-medium truncate">{item.name}</p><p className="text-xs text-brand-grey">{fmtSAR(item.price)} {item.net_price ? tr('({net_price} net)', { net_price: fmtSAR(item.net_price) }) : tr('(no net price)')}</p></div>
                        <Badge variant={item.is_available ? 'success' : 'secondary'}>{item.is_available ? tr('Available') : tr('Hidden')}</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}


      {editingOwner && (
        <OwnerDetailsDialog business={editingOwner} onClose={() => setEditingOwner(null)}
          onSaved={() => { setEditingOwner(null); setTick(t => t + 1); }} />
      )}

      {onboarding && (
        <MerchantOnboarding vertical="food" initial={onboarding.business}
          onClose={() => setOnboarding(null)} onRefresh={() => setTick(t => t + 1)} />
      )}
    </div>
  );
}
