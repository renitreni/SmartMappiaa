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


// Restaurant logo / menu photo upload. The shared field does the work; food
// only supplies its own signed-URL endpoint.
function ImageUploadField({ merchantId, kind, value, onChange }) {
  return (
    <SharedImageUploadField
      kind={kind}
      value={value}
      onChange={onChange}
      ready={!!merchantId}
      notReadyHint={`Save the restaurant first, then edit it to upload ${
        kind === 'logo' ? 'a logo' : 'a photo'
      }.`}
      getSignedUrl={(body) => api.adminFoodMerchantImageSignedUrl(merchantId, body)}
    />
  );
}

// Item category. The platform markup now comes from the net price (below),
// not from this bucket — item_type only falls back to a flat margin (SAR 5 /
// SAR 3) for items left WITHOUT a net price.
const ITEM_TYPES = [
  { value: 'meal_package', label: 'Meal / package' },
  { value: 'drink_dessert_addon', label: 'Drink / dessert / add-on' },
];

const NEXT_STATUS = {
  accepted: { status: 'preparing', label: 'Start preparing' },
  preparing: { status: 'ready', label: 'Mark ready' },
  ready: { status: 'out_for_delivery', label: 'Out for delivery' },
  out_for_delivery: { status: 'delivered', label: 'Mark delivered' },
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
  const cls = 'p-4 min-w-0 text-left w-full h-full';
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
  { id: 'medium', label: 'Medium', price: '', enabled: true },
  { id: 'large', label: 'Large', price: '', enabled: true },
];

// Live markup preview for the item form: list price - net price.
function markupHint(price, netPrice) {
  if (netPrice === '' || netPrice == null) {
    return { text: 'No net price — a flat SAR 5 / SAR 3 margin applies.', tone: 'muted' };
  }
  const p = Number(price);
  const n = Number(netPrice);
  if (Number.isNaN(p) || Number.isNaN(n)) return { text: '—', tone: 'muted' };
  const diff = p - n;
  return { text: `Platform markup: ${fmtSAR(diff)}`, tone: diff >= 0 ? 'success' : 'destructive' };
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
  const meta = foodStatusMeta[status] || { label: status, tone: 'muted', icon: Inbox };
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
            From
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass + ' w-40' } />
          </label>
          <label className="flex items-center gap-2 text-sm font-medium">
            To
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass + ' w-40' } />
          </label>
          <button onClick={() => setRevision(n => n + 1)} disabled={loading || !valid} className={btnPrimary}><RefreshCw className="w-4 h-4" /> Load</button>
        </div>
      </div>

      {!valid ? <p>Choose a valid date range.</p> : loading ? <Spinner /> : !report ?
        <p role="alert">Could not load settlement. Try loading again.</p> : <>
      <p>{report.rows.length} orders</p>
      <Card>
        <div className="ac-fit overflow-x-auto">
          <table className="ac-rows w-full text-sm">
            <thead>
              <tr className="border-b border-brand-border bg-brand-surface/50">
                {['Code', 'Date', 'Restaurant', 'Status', 'Payment', 'Subtotal', 'Delivery', 'Driver Fee', 'Platform', 'VAT', 'Total', 'Method'].map((h) => (
                  <th key={h} className="p-3 text-left font-semibold text-brand-grey">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.rows.map((o) => (
                <tr key={o.orderCode} className="border-b border-brand-border/50 hover:bg-brand-surface/30">
                  <td data-label="Code" data-card="wide" className="p-3 font-mono">{o.orderCode}</td>
                  <td data-label="Date" className="p-3">{new Date(o.date).toLocaleDateString()}</td>
                  <td data-label="Restaurant" data-card="title" className="p-3">{o.merchant || '—'}</td>
                  <td data-label="Status" className="p-3"><StatusBadge status={o.status} /></td>
                  <td data-label="Payment" className="p-3"><PaymentBadge status={o.paymentStatus} /></td>
                  <td data-label="Subtotal" className="p-3 tabular-nums">{fmtSAR(o.subtotal)}</td>
                  <td data-label="Delivery" className="p-3 tabular-nums">{fmtSAR(o.deliveryFee)}</td>
                  <td data-label="Driver Fee" className="p-3 tabular-nums">{fmtSAR(o.driverFee)}</td>
                  <td data-label="Platform" className="p-3 tabular-nums">{fmtSAR(o.platformMarkup)}</td>
                  <td data-label="VAT" className="p-3 tabular-nums">{fmtSAR(o.vat)}</td>
                  <td data-label="Total" className="p-3 tabular-nums font-bold">{fmtSAR(o.total)}</td>
                  <td data-label="Method" className="p-3">{o.paymentMethod}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Online Owed to Restaurant', value: fmtSAR(report.totals.onlineOwedToRestaurant) },
          { label: 'Online Markup Kept', value: fmtSAR(report.totals.onlineMarkupKept) },
          { label: 'Cash Collected by Rider', value: fmtSAR(report.totals.cashCollectedByRider) },
          { label: 'Cash Restaurant Payout', value: fmtSAR(report.totals.cashRestaurantPayout) },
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
    createColumn({ key: 'name', card: 'title', header: 'Name', cell: (r) => <strong>{r.name}</strong> }),
    createColumn({ key: 'cuisine_type', header: 'Cuisine', cell: (r) => r.cuisine_type || '—' }),
    createColumn({ key: 'status', header: 'Status', cell: (r) => (
      <Badge variant={r.status === 'suspended' ? 'destructive' : r.is_active ? 'success' : 'secondary'}>
        {r.status === 'suspended' ? 'Suspended' : r.is_active ? 'Active' : 'Inactive'}
      </Badge>
    )}),
    createColumn({ key: 'credit', header: 'Credit', cell: (r) => (
      <CreditBadge used={Number(r.credit_used || 0)} limit={Number(r.credit_limit || 0)} />
    )}),
    createColumn({ key: 'orders_today', header: 'Orders Today', cell: (r) => r.orders_today ?? '\u2014' }),
    createColumn({ key: 'owner', card: 'wide', header: 'Owner', cell: (r) => r.owner ? (
      <div>
        {r.owner.full_name && <p className="font-medium">{r.owner.full_name}</p>}
        <p className="text-sm">{r.owner.email}</p>
        {r.canEditOwner === true && r.ownerId && (
          <button type="button" className="mt-1 text-xs font-bold text-brand-orange-deep hover:underline"
            onClick={event => { event.stopPropagation(); setEditingOwner(r); }}>
            Edit owner details
          </button>
        )}
      </div>
    ) : (
      <button className={btnGhost} onClick={() => setOnboarding({ business: r })}>Set up owner</button>
    )}),
    createColumn({ key: 'actions', header: 'Actions', cell: (r) => (
      <div className="flex gap-1">
        <button onClick={() => { setEditingMerchant(r); setMerchantForm({ name: r.name, cuisine_type: r.cuisine_type || '', description: r.description || '', address: r.address || '', street: r.street || '', building_number: r.building_number || '', lat: r.lat, lng: r.lng, is_active: r.is_active, is_featured: r.is_featured, badge: r.badge || '', credit_limit: r.credit_limit }); }} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
        <button onClick={async () => { if (await confirmAction({ title: r.status === 'suspended' ? 'Reactivate Restaurant' : 'Suspend Restaurant', text: r.status === 'suspended' ? `Reactivate ${r.name}?` : `Suspend ${r.name}? They cannot accept new orders.`, confirmText: r.status === 'suspended' ? 'Reactivate' : 'Suspend', variant: r.status === 'suspended' ? 'default' : 'destructive' })) { setBusyId(r.id); try { await (r.status === 'suspended' ? api.adminFoodReactivate(r.id) : api.adminFoodSuspend(r.id, 'Suspended by admin')); notifySuccess(r.status === 'suspended' ? 'Restaurant reactivated' : 'Restaurant suspended'); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === r.id} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={r.status === 'suspended' ? 'Reactivate' : 'Suspend'}>
          {r.status === 'suspended' ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldX className="w-3.5 h-3.5" />}
        </button>
        <button onClick={async () => { setViewingMenu(r); const menu = await api.adminFoodMerchantMenu(r.id); setViewingMenuItems(menu); }} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title="Menu"><Menu className="w-3.5 h-3.5" /></button>
        <button onClick={() => setOnboarding({ business: r })} className={btnGhost + " !py-1.5 !px-2.5 !text-xs"} title="Owner" aria-label="Manage owner"><User className="w-3.5 h-3.5" /></button>
        <button onClick={async () => { if (await confirmAction({ title: 'Replenish Credit', text: `Add credit to ${r.name}?`, confirmText: 'Replenish' })) { setBusyId(r.id); try { await api.adminFoodCredit(r.id, { amount: 300 }); notifySuccess('Credit replenished'); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title="Credit"><Coins className="w-3.5 h-3.5" /></button>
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
    createColumn({ key: 'details', card: 'action', header: 'Order', sortable: false, cell: o => (
      <button type="button" aria-expanded={expandedCode === o.order_code}
        className="font-bold underline" onClick={() => toggleOrder(o.order_code)}>
        {expandedCode === o.order_code ? 'Hide' : 'Details'}
      </button>
    ) }),
    createColumn({ key: 'orderCode', card: 'wide', header: 'Code', cell: (o) => <code className="font-mono text-xs">{o.order_code}</code> }),
    createColumn({ key: 'merchant', card: 'title', header: 'Restaurant', cell: (o) => o.merchant?.name || '—' }),
    createColumn({ key: 'customer', header: 'Customer', cell: (o) => o.customer?.name || '—' }),
    createColumn({ key: 'status', header: 'Status', cell: (o) => <StatusBadge status={o.status} /> }),
    createColumn({ key: 'paymentStatus', card: 'wide', header: 'Payment', cell: (o) => (
      <div className="flex flex-wrap items-center gap-2">
        {o.proofUrl ? <span className="text-xs font-bold text-amber-800">Proof submitted</span> : <PaymentBadge status={o.payment_status} />}
        <PaymentProof order={o} />
      </div>
    ) }),
    createColumn({ key: 'total', header: 'Total', cell: (o) => <span className="tabular-nums font-medium">{fmtSAR(o.total)}</span> }),
    createColumn({ key: 'driver', header: 'Driver', cell: (o) => o.driver?.name || '—' }),
    createColumn({ key: 'createdAt', header: 'Created', cell: (o) => new Date(o.created_at).toLocaleString() }),
  ], [expandedCode, toggleOrder]);

  const orderFilterFields = useMemo(() => [
    { key: 'status', label: 'Status', filterType: 'select', options: [
      { value: '', label: 'All' },
      { value: 'pending', label: 'Pending' },
      { value: 'accepted', label: 'Accepted' },
      { value: 'preparing', label: 'Preparing' },
      { value: 'ready', label: 'Ready' },
      { value: 'out_for_delivery', label: 'Out for delivery' },
      { value: 'delivered', label: 'Delivered' },
      { value: 'cancelled', label: 'Cancelled' },
      { value: 'rejected', label: 'Rejected' },
    ]},
    { key: 'payment_status', label: 'Payment', filterType: 'select', options: [
      { value: '', label: 'All' },
      { value: 'awaiting', label: 'Awaiting' },
      { value: 'paid', label: 'Paid' },
      { value: 'failed', label: 'Failed' },
      { value: 'refunded', label: 'Refunded' },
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
    createColumn({ key: 'orderCode', card: 'wide', header: 'Code', cell: (r) => <code className="font-mono text-xs">{r.orderCode}</code> }),
    createColumn({ key: 'merchant', card: 'title', header: 'Restaurant', cell: (r) => r.merchant || '—' }),
    createColumn({ key: 'customer', header: 'Customer', cell: (r) => r.customer || '—' }),
    createColumn({ key: 'total', header: 'Amount', cell: (r) => <span className="tabular-nums font-medium text-red-600">{fmtSAR(r.total)}</span> }),
    createColumn({ key: 'reason', card: 'wide', header: 'Reason', cell: (r) => r.reason || '—' }),
    createColumn({ key: 'cancelledBy', header: 'Cancelled By', cell: (r) => r.cancelledBy || '—' }),
    createColumn({ key: 'cancelledAt', header: 'Date', cell: (r) => r.cancelledAt ? new Date(r.cancelledAt).toLocaleString() : '—' }),
    createColumn({ key: 'actions', header: 'Action', cell: (r) => (
      <button onClick={async () => { if (await confirmAction({ title: 'Process Refund', text: `Refund ${fmtSAR(r.total)} for order ${r.orderCode}?`, confirmText: 'Refund', variant: 'destructive' })) { setBusyId(r.orderCode); try { await api.adminFoodRefund(r.orderCode); notifySuccess('Refund processed'); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === r.orderCode} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs text-red-600 hover:bg-red-50'} title="Process Refund">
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
          <p className="text-xs text-brand-grey uppercase tracking-wider">Credit Limit</p>
          <p className="font-bold">{fmtSAR(row.credit_limit)}</p>
        </div>
        <div>
          <p className="text-xs text-brand-grey uppercase tracking-wider">Credit Used</p>
          <p className="font-bold text-red-600">{fmtSAR(row.credit_used)}</p>
        </div>
        <div>
          <p className="text-xs text-brand-grey uppercase tracking-wider">Status</p>
          <p className="font-bold">{row.status || (row.is_active ? 'Active' : 'Inactive')}</p>
        </div>
        <div>
          <p className="text-xs text-brand-grey uppercase tracking-wider">Owner</p>
          <p className="font-bold">{row.owner?.full_name || row.owner?.email || '—'}</p>
        </div>
      </div>
      <div className="mt-3 pt-3 border-t border-brand-border">
        <p className="text-xs text-brand-grey uppercase tracking-wider mb-2">Address</p>
        <p className="text-sm">{formatAddressDetail(row.address, row.street, row.building_number, null, null, null)}</p>
      </div>
    </div>
  );

  const renderOrderExpanded = (row) => (
    <div className="sm:p-4 sm:border-t border-brand-border sm:bg-brand-surface/30 space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">Order Code</p><p className="font-mono font-bold break-all">{row.order_code}</p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">Status</p><p><StatusBadge status={row.status} /></p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">Payment</p><p><PaymentBadge status={row.payment_status} /></p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">Total</p><p className="font-bold">{fmtSAR(row.total)}</p></div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">Customer</p><p>{row.customer?.name || '—'}</p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">Phone</p><p>{row.customer?.phone || '—'}</p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">Restaurant</p><p>{row.merchant?.name || '—'}</p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">Driver</p><p>{row.driver?.name || 'Unassigned'}</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        {/* STC Pay screenshot */}
        <PaymentProof order={row} />
        {/* Accept */}
        {row.status === 'pending' && (row.payment_method === 'cash' || row.payment_status === 'paid') && (
          <button onClick={async () => { if (await confirmAction({ title: 'Accept Order', text: 'Accept this order on behalf of the restaurant?', confirmText: 'Accept' })) { setBusyId(row.order_code); try { await api.adminFoodAcceptOrder(row.order_code); notifySuccess('Order accepted'); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnPrimary + ' !text-xs'}><Check className="w-3.5 h-3.5 mr-1" /> Accept</button>
        )}
        {/* Reject */}
        {row.status === 'pending' && (
          <button onClick={async () => { if (await confirmAction({ title: 'Reject Order', text: 'Reject this order? The customer will be notified.', confirmText: 'Reject', variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminFoodRejectOrder(row.order_code, 'Rejected by admin'); notifySuccess('Order rejected'); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><X className="w-3.5 h-3.5 mr-1" /> Reject</button>
        )}
        {/* Verify Payment */}
        {row.payment_status === 'awaiting' && row.payment_method !== 'cash' && (
          <button onClick={async () => { if (await confirmAction({ title: 'Verify Payment', text: 'Mark payment as verified?', confirmText: 'Verify' })) { setBusyId(row.order_code); try { await api.adminFoodVerifyPayment(row.order_code); notifySuccess('Payment verified'); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnPrimary + ' !text-xs'}><ShieldCheck className="w-3.5 h-3.5 mr-1" /> Verify</button>
        )}
        {/* Reject Payment */}
        {row.payment_status === 'awaiting' && row.payment_method !== 'cash' && (
          <button onClick={async () => { if (await confirmAction({ title: 'Reject Payment', text: 'Reject this payment proof?', confirmText: 'Reject', variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminFoodRejectPayment(row.order_code, 'Rejected by admin'); notifySuccess('Payment rejected'); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><ShieldX className="w-3.5 h-3.5 mr-1" /> Reject Payment</button>
        )}
        {/* Assign Driver */}
        {['accepted', 'preparing', 'ready'].includes(row.status) && !row.driver && (
          <button onClick={() => setViewingOrder(row)} className={btnGhost + ' !text-xs'}><Bike className="w-3.5 h-3.5 mr-1" /> Assign Driver</button>
        )}
        {/* Advance Status */}
        {NEXT_STATUS[row.status] && (
          <button onClick={async () => { setBusyId(row.order_code); try { await api.adminFoodOrderStatus(row.order_code, NEXT_STATUS[row.status].status); notifySuccess(`Order status updated to ${NEXT_STATUS[row.status].label}`); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }} disabled={busyId === row.order_code} className={btnPrimary + ' !text-xs'}><ChevronRight className="w-3.5 h-3.5 mr-1" /> {NEXT_STATUS[row.status].label}</button>
        )}
        {/* Cancel */}
        {['pending', 'accepted', 'preparing', 'ready'].includes(row.status) && (
          <button onClick={async () => { if (await confirmAction({ title: 'Cancel Order', text: 'Cancel this order? This will refund the customer if paid.', confirmText: 'Cancel', variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminFoodCancelOrder(row.order_code, 'Cancelled by admin'); notifySuccess('Order cancelled'); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><Trash2 className="w-3.5 h-3.5 mr-1" /> Cancel</button>
        )}
        {/* Refund */}
        {['cancelled', 'rejected'].includes(row.status) && row.payment_status === 'paid' && (
          <button onClick={async () => { if (await confirmAction({ title: 'Refund Order', text: `Refund ${fmtSAR(row.total)} to the customer?`, confirmText: 'Refund', variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminFoodRefund(row.order_code); notifySuccess('Refund processed'); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><Undo2 className="w-3.5 h-3.5 mr-1" /> Refund</button>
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
        <Stat label="Restaurants" value={overview?.merchants ?? "—"} icon={Store} />
        <Stat label="Live Orders" value={overview?.liveOrders ?? "—"} onClick={() => showList('orders', 'live')} accent icon={ClipboardList} />
        <Stat label="Payments to Verify" value={overview?.paymentsAwaitingReview ?? "—"} onClick={() => showList('orders', 'review')} icon={ShieldCheck} />
        <Stat label="Refunds Owed" onClick={() => showList('refunds')} value={overview?.refundsOwed ?? "—"} accent icon={Undo2} />
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:-mx-5 sm:px-5 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 xl:mx-0 xl:px-0 no-scrollbar">
        {[
          { id: 'restaurants', label: 'Restaurants', icon: Store },
          { id: 'orders', label: 'Orders', icon: ClipboardList },
          { id: 'refunds', label: 'Refunds', icon: Undo2 },
          { id: 'settlement', label: 'Settlement', icon: Receipt },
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
          <button type="button" className={btnPrimary} onClick={() => setOnboarding({ business: null })}>Add restaurant</button>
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
          emptyMessage="No restaurants found"
          emptyIcon={Store}
          expandable={true}
          renderExpanded={renderRestaurantExpanded}
        />
      )}

      {scope && <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-peach px-4 py-2">
        <strong>{{ live: 'Live orders', review: 'Payments to verify', outOfStock: 'Out of stock' }[scope]}</strong>
        <button className={btnGhost} onClick={() => setScope('')}>Show all</button>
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
          emptyMessage="No orders found"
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
          emptyMessage="No refunds pending"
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
              <h2 className="text-lg font-semibold">Edit Restaurant</h2>
              <button type="button" aria-label="Close" onClick={() => setEditingMerchant(null)} className="p-3 rounded-lg hover:bg-brand-surface"><X className="w-5 h-5" /></button>
            </div>
            <form className="p-4 space-y-4" onSubmit={async (event) => {
              event.preventDefault();
              setMerchantFormBusy(true);
              try {
                // The restaurant PATCH rejects empty badge strings and credit_limit.
                const changes = { ...merchantForm, badge: merchantForm.badge || null };
                if (changes.credit_limit === editingMerchant.credit_limit) delete changes.credit_limit;
                await api.adminFoodUpdateMerchant(editingMerchant.id, changes);
                notifySuccess('Restaurant updated');
                setEditingMerchant(null);
                setTick(t => t + 1);
              } catch {
                // The API client displays the validation error.
              } finally {
                setMerchantFormBusy(false);
              }
            }}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name"><input value={merchantForm.name} onChange={(e) => setMerchantForm(f => ({ ...f, name: e.target.value }))} className={inputClass} required maxLength={MAX_NAME_LENGTH} /></Field>
                <Field label="Cuisine Type"><input value={merchantForm.cuisine_type} onChange={(e) => setMerchantForm(f => ({ ...f, cuisine_type: e.target.value }))} className={inputClass} /></Field>
                <Field label="Description" colSpan={2}><textarea value={merchantForm.description} onChange={(e) => setMerchantForm(f => ({ ...f, description: e.target.value }))} className={inputClass} rows={3} /></Field>
                <Field label="Address" colSpan={2}><input value={merchantForm.address} onChange={(e) => setMerchantForm(f => ({ ...f, address: e.target.value }))} className={inputClass} /></Field>
                <Field label="Street"><input value={merchantForm.street} onChange={(e) => setMerchantForm(f => ({ ...f, street: e.target.value }))} className={inputClass} /></Field>
                <Field label="Building #"><input value={merchantForm.building_number} onChange={(e) => setMerchantForm(f => ({ ...f, building_number: e.target.value }))} className={inputClass} /></Field>
                <Field label="Latitude"><input type="number" step="any" value={merchantForm.lat} onChange={(e) => setMerchantForm(f => ({ ...f, lat: e.target.value }))} className={inputClass} /></Field>
                <Field label="Longitude"><input type="number" step="any" value={merchantForm.lng} onChange={(e) => setMerchantForm(f => ({ ...f, lng: e.target.value }))} className={inputClass} /></Field>
                <Field label="Credit Limit"><input type="number" value={merchantForm.credit_limit} onChange={(e) => setMerchantForm(f => ({ ...f, credit_limit: Number(e.target.value) }))} className={inputClass} /></Field>
                <Field label="Active"><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={merchantForm.is_active} onChange={(e) => setMerchantForm(f => ({ ...f, is_active: e.target.checked }))} /> Yes</label></Field>
                <Field label="Featured"><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={merchantForm.is_featured} onChange={(e) => setMerchantForm(f => ({ ...f, is_featured: e.target.checked }))} /> Yes</label></Field>
                <Field label="Badge"><input value={merchantForm.badge} onChange={(e) => setMerchantForm(f => ({ ...f, badge: e.target.value }))} className={inputClass} placeholder="e.g. Popular, New" /></Field>
              </div>
              <div className="pt-4 border-t border-brand-border flex justify-end gap-2">
                <button type="button" onClick={() => setEditingMerchant(null)} className={btnGhost}>Cancel</button>
                <button type="submit" disabled={merchantFormBusy} className={btnPrimary}><Spinner className="w-4 h-4" /> Save</button>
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
              <h2 className="text-lg font-semibold">Menu for {viewingMenu.name}</h2>
              <button onClick={() => { setViewingMenu(null); setViewingMenuItems(null); }} className="p-2 rounded-lg hover:bg-brand-surface"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 space-y-4">
              {(viewingMenuItems.categories || []).map((cat) => (
                <div key={cat.id} className="border border-brand-border rounded-xl overflow-hidden">
                  <div className="p-3 bg-brand-surface/50 font-semibold flex items-center justify-between">{cat.name} <span className="text-sm font-normal text-brand-grey">{cat.items?.length || 0} items</span></div>
                  <div className="divide-y divide-brand-border">
                    {(cat.items || []).map((item) => (
                      <div key={item.id} className="p-3 flex items-center gap-3 hover:bg-brand-surface/30">
                        <div className="flex-1 min-w-0"><p className="font-medium truncate">{item.name}</p><p className="text-xs text-brand-grey">{fmtSAR(item.price)} {item.net_price ? `(${fmtSAR(item.net_price)} net)` : '(no net price)'}</p></div>
                        <Badge variant={item.is_available ? 'success' : 'secondary'}>{item.is_available ? 'Available' : 'Hidden'}</Badge>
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
