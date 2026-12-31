import PaymentProof from './PaymentProof';
// ---------------------------------------------------------------------
// Admin — the Ecommerce (shop) vertical (V2 using DataTable).
// ---------------------------------------------------------------------
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Store, Package, ClipboardList, Boxes, Receipt, Pencil, Trash2, Check, X,
  UserPlus, RefreshCw, ShieldX, ShieldCheck, Wallet, Banknote, Inbox,
  Sparkles, Undo2, AlertTriangle, CreditCard, User, DollarSign,
  Package as PackageIcon, RotateCcw, Coins, Clock, Bike,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatAddressDetail } from '../lib/address';
import { fmtSAR, shopStatusMeta, shopPaymentMeta, TONE_CLASSES } from '../lib/constants';
import { notifySuccess, notifyError, confirmAction } from '../lib/notify';
import { Card, Badge, Field, Spinner, inputClass, btnPrimary, btnGhost } from '../components/ui';
import StoreHoursEditor from '../components/StoreHoursEditor';
import { AdminActionDialog, AssignDriverDialog } from './AdminActionDialog';
import CustomDropdown from '../../components/CustomDropdown';
import OwnerDetailsDialog from './OwnerDetailsDialog.jsx';
import MerchantOnboarding from './MerchantOnboarding.jsx';
import { businessRow } from './merchantOnboarding.js';
import { DataTable, createColumn } from '../components/DataTable';
import { isRTL, LOCALE, tr } from '../../lib/i18n.js';

const SECTIONS = [
  { id: 'stores', label: tr('Stores'), icon: Store },
  { id: 'catalogue', label: tr('Catalogue'), icon: Package },
  { id: 'orders', label: tr('Orders'), icon: ClipboardList },
  { id: 'inventory', label: tr('Inventory'), icon: Boxes },
  { id: 'refunds', label: tr('Refunds'), icon: Undo2 },
  { id: 'settlement', label: tr('Settlement'), icon: Receipt },
];

function Stat({ label, value, tone, icon: Icon, hint, onClick }) {
  const accents = { red: 'bg-red-50 text-red-600', green: 'bg-emerald-50 text-emerald-600', orange: 'bg-brand-orange/12 text-brand-orange' };
  const inner = (
    <>
      {Icon && (
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${accents[tone] || 'bg-brand-muted text-brand-dark'}`}>
          <Icon className="w-4 h-4" />
        </span>
      )}
      <p className="text-[11px] font-bold text-brand-grey uppercase tracking-wider">{label}</p>
      <p className={`text-lg sm:text-xl font-black tabular-nums mt-1 break-words ${tone === 'red' ? 'text-red-600' : 'text-brand-black'}`}>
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

function StatusBadge({ status }) {
  const meta = shopStatusMeta[status] || { label: tr(status), tone: 'muted' };
  return <Badge variant={meta.tone} className="gap-1">{meta.icon && <meta.icon className="w-3 h-3" />}{meta.label}</Badge>;
}

function PaymentBadge({ status }) {
  const meta = shopPaymentMeta(status);
  return <Badge variant={meta.tone} className="gap-1">{meta.icon && <meta.icon className="w-3 h-3" />}{meta.label}</Badge>;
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
    api.adminShopSettlement(from, to)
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
      <p>{tr('{length} orders', { length: report.orders.length })}</p>
      <Card>
        <div className="ac-fit overflow-x-auto">
          <table className="ac-rows w-full text-sm">
            <thead>
              <tr className="border-b border-brand-border bg-brand-surface/50">
                {['Code', 'Date', 'Store', 'Subtotal', 'Delivery', 'Driver Fee', 'Platform', 'VAT', 'Total', 'Method', 'Payment'].map((h) => (
                  <th key={h} className="p-3 text-start font-semibold text-brand-grey">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.orders.map((o) => (
                <tr key={o.orderCode} className="border-b border-brand-border/50 hover:bg-brand-surface/30">
                  <td data-label="Code" data-card="wide" className="p-3 font-mono">{o.orderCode}</td>
                  <td data-label="Date" className="p-3">{new Date(o.date).toLocaleDateString(LOCALE)}</td>
                  <td data-label="Store" data-card="title" className="p-3">{o.store || '—'}</td>
                  <td data-label="Subtotal" className="p-3 tabular-nums">{fmtSAR(o.subtotal)}</td>
                  <td data-label="Delivery" className="p-3 tabular-nums">{fmtSAR(o.deliveryCharge)}</td>
                  <td data-label="Driver Fee" className="p-3 tabular-nums">{fmtSAR(o.driverFee)}</td>
                  <td data-label="Platform" className="p-3 tabular-nums">{fmtSAR(o.platformMarkup)}</td>
                  <td data-label="VAT" className="p-3 tabular-nums">{fmtSAR(o.vat)}</td>
                  <td data-label="Total" className="p-3 tabular-nums font-bold">{fmtSAR(o.total)}</td>
                  <td data-label="Method" className="p-3">{tr(o.paymentMethod)}</td>
                  <td data-label="Payment" className="p-3"><PaymentBadge status={o.paymentStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: tr('Online Owed to Store'), value: fmtSAR(report.totals.onlineOwedToStore) },
          { label: tr('Online Markup Kept'), value: fmtSAR(report.totals.onlineMarkupKept) },
          { label: tr('Cash Collected by Rider'), value: fmtSAR(report.totals.cashCollectedByRider) },
          { label: tr('Cash Store Payout'), value: fmtSAR(report.totals.cashStorePayout) },
        ].map((s) => (
          <Stat key={s.label} label={s.label} value={s.value} icon={DollarSign} />
        ))}
      </div>
      </>}
    </div>
  );
}

export default function ShopAdmin() {
  const [activeTab, setActiveTab] = useState('stores');
  const [tick, setTick] = useState(0);
  const [scope, setScope] = useState('');
  function showList(tab, filter = '') {
    setScope(filter);
    setActiveTab(tab);
    setExpandedCode(null);
  }
  const [editingStore, setEditingStore] = useState(null);
  const [storeForm, setStoreForm] = useState({});
  const [storeFormBusy, setStoreFormBusy] = useState(false);
  const [hoursStore, setHoursStore] = useState(null);
  const [product, setProduct] = useState(null);
  const [categories, setCategories] = useState([]);
  const [saving, setSaving] = useState(false);
  const saveProduct = useCallback(async (id, fields) => {
    setSaving(true);
    try {
      await api.adminShopUpdateProduct(id, fields);
      setProduct(null);
      notifySuccess(tr('Product updated'));
    } catch (error) {
      notifyError(error.message);
    } finally {
      setSaving(false);
      setTick(n => n + 1);
    }
  }, []);
  const [catalogueStore, setCatalogueStore] = useState(null);
  const [viewingOrder, setViewingOrder] = useState(null);
  const [editingOwner, setEditingOwner] = useState(null);
  const [onboarding, setOnboarding] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [expandedCode, setExpandedCode] = useState(null);
  const toggleOrder = useCallback(code => setExpandedCode(current => current === code ? null : code), []);
  const [overview, setOverview] = useState(null);
  useEffect(() => {
    let active = true;
    api.adminShopOverview()
      .then(data => { if (active) setOverview(data); })
      .catch(() => { if (active) setOverview(null); });
    return () => { active = false; };
  }, [tick, activeTab]);

  const storeColumns = useMemo(() => [
    createColumn({ key: 'name', card: 'title', header: tr('Name'), cell: (s) => <strong>{s.name}</strong> }),
    createColumn({ key: 'cuisine_type', header: tr('Category'), cell: (s) => s.cuisine_type || '—' }),
    createColumn({ key: 'status', header: tr('Status'), cell: (s) => (
      <Badge variant={s.status === 'suspended' ? 'destructive' : s.is_active ? 'success' : 'secondary'}>
        {s.status === 'suspended' ? tr('Suspended') : s.is_active ? tr('Active') : tr('Inactive')}
      </Badge>
    )}),
    createColumn({ key: 'credit', header: tr('Credit'), cell: (s) => (
      <div className="flex items-center gap-1">
        <span className={`text-[11px] font-bold ${Number(s.credit_used) >= Number(s.credit_limit) ? 'text-red-600' : Number(s.credit_used) >= Number(s.credit_limit) * 0.8 ? 'text-amber-600' : 'text-emerald-600'}`}>
          {fmtSAR(s.credit_used)} / {fmtSAR(s.credit_limit)}
        </span>
        {Number(s.credit_limit) > 0 && (
          <span className="text-[10px] text-brand-grey">
            {(Number(s.credit_used) / Number(s.credit_limit) * 100).toFixed(0)}%
          </span>
        )}
      </div>
    )}),
    createColumn({ key: 'products_count', header: tr('Products'), cell: (s) => s.products_count ?? '\u2014' }),
    createColumn({ key: 'categories_count', header: tr('Categories'), cell: (s) => s.categories_count ?? '\u2014' }),
    createColumn({ key: 'owner', card: 'wide', header: tr('Owner'), cell: (s) => s.owner ? (
      <div>
        {s.owner.full_name && <p className="font-medium">{s.owner.full_name}</p>}
        <p className="text-sm">{s.owner.email}</p>
        {s.canEditOwner === true && s.ownerId && (
          <button type="button" className="mt-1 text-xs font-bold text-brand-orange-deep hover:underline"
            onClick={event => { event.stopPropagation(); setEditingOwner(s); }}>
            {tr('Edit owner details')}
          </button>
        )}
      </div>
    ) : (
      <button className={btnGhost} onClick={() => setOnboarding({ business: s })}>{tr('Set up owner')}</button>
    )}),
    createColumn({ key: 'actions', header: tr('Actions'), cell: (s) => (
      <div className="flex gap-1">
        <button onClick={() => { setEditingStore(s); setStoreForm({ name: s.name, cuisine_type: s.cuisine_type || '', description: s.description || '', address: s.address || '', street: s.street || '', building_number: s.building_number || '', lat: s.lat, lng: s.lng, is_active: s.is_active, is_featured: s.is_featured, badge: s.badge || '', credit_limit: s.credit_limit }); }} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={tr('Edit')}><Pencil className="w-3.5 h-3.5" /></button>
        <button onClick={async () => { if (await confirmAction({ title: s.status === 'suspended' ? tr('Reactivate Store') : tr('Suspend Store'), text: s.status === 'suspended' ? tr('Reactivate {name}?', { name: s.name }) : tr('Suspend {name}? They cannot accept new orders.', { name: s.name }), confirmText: s.status === 'suspended' ? tr('Reactivate') : tr('Suspend'), variant: s.status === 'suspended' ? 'default' : 'destructive' })) { setBusyId(s.id); try { await (s.status === 'suspended' ? api.adminShopReactivate(s.id) : api.adminShopSuspend(s.id, 'Suspended by admin')); notifySuccess(s.status === 'suspended' ? tr('Store reactivated') : tr('Store suspended')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === s.id} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={s.status === 'suspended' ? tr('Reactivate') : tr('Suspend')}>
          {s.status === 'suspended' ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldX className="w-3.5 h-3.5" />}
        </button>
        <button onClick={() => { setCatalogueStore(s); setActiveTab('catalogue'); }} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={tr('Catalogue')}><PackageIcon className="w-3.5 h-3.5" /></button>
        <button onClick={() => setOnboarding({ business: s })} className={btnGhost + " !py-1.5 !px-2.5 !text-xs"} title={tr('Owner')} aria-label={tr('Manage owner')}><User className="w-3.5 h-3.5" /></button>
        <button onClick={async () => { if (await confirmAction({ title: tr('Replenish Credit'), text: tr('Add credit to {name}?', { name: s.name }), confirmText: tr('Replenish') })) { setBusyId(s.id); try { await api.adminShopCredit(s.id, { amount: 300 }); notifySuccess(tr('Credit replenished')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={tr('Credit')}><Coins className="w-3.5 h-3.5" /></button>
        <button onClick={() => setHoursStore(s)} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={tr('Hours')}><Clock className="w-3.5 h-3.5" /></button>
      </div>
    )}),
  ], []);

  const fetchStores = useCallback(async (params) => {
    const res = await api.adminShopStores(params);
    return {
      data: (res.stores || res.data || []).map(s => ({
        ...businessRow(s),
        products_count: s.products_count ?? '\u2014',
        categories_count: s.categories_count ?? '\u2014',
      })),
      pagination: res.pagination || { total: res.total || 0, totalPages: res.totalPages || 1, page: res.page || 1, limit: res.limit || 25 },
    };
  }, []);

  const catalogueColumns = useMemo(() => [
    createColumn({ key: 'name', card: 'title', header: tr('Product'), cell: (p) => <strong>{p.name}</strong> }),
    createColumn({ key: 'category', header: tr('Category'), cell: (p) => p.category?.name || '—' }),
    createColumn({ key: 'brand', header: tr('Brand'), cell: (p) => p.brand || '—' }),
    createColumn({ key: 'netPrice', header: tr('Net Price'), cell: (p) => (
      <input
        type="number"
        step="0.01"
        defaultValue={p.net_price ?? ''}
        key={String(p.net_price) + '-' + tick}
        min="0.01" max="1000000" aria-label={`${tr('Net price for')} ` + p.name}
        disabled={saving}
        onBlur={event => {
          const input = event.currentTarget;
          if (!input.reportValidity()) return;
          const price = input.value === '' ? null : input.valueAsNumber;
          if (price !== (p.net_price == null ? null : Number(p.net_price))) saveProduct(p.id, { net_price: price });
        }}
        className={inputClass + ' w-24 text-end'}
        placeholder="—"
      />
    )}),
    createColumn({ key: 'price', header: tr('List Price'), cell: (p) => <span className="tabular-nums">{fmtSAR(p.price)}</span> }),
    createColumn({ key: 'markup', header: tr('Markup'), cell: (p) => {
      if (!p.net_price) return <span className="text-brand-grey">—</span>;
      const markup = Number(p.price) - Number(p.net_price);
      return <span className={`tabular-nums font-medium ${markup >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{fmtSAR(markup)}</span>;
    }}),
    createColumn({ key: 'stock', header: tr('Stock'), cell: (p) => (
      <span className={`tabular-nums font-medium ${p.track_stock && p.stock_quantity <= p.low_stock_threshold ? 'text-red-600' : p.track_stock && p.stock_quantity === 0 ? 'text-red-600' : ''}`}>
        {p.track_stock ? `${p.stock_quantity}` : '∞'}
      </span>
    )}),
    createColumn({ key: 'lowStock', header: tr('Low Threshold'), cell: (p) => p.track_stock ? p.low_stock_threshold : '—' }),
    createColumn({ key: 'trackStock', header: tr('Track'), cell: (p) => (
      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={p.track_stock}
          disabled={saving}
          onChange={e => saveProduct(p.id, { track_stock: e.target.checked })}
        />
      </label>
    )}),
    createColumn({ key: 'available', header: tr('Available'), cell: (p) => (
      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={p.is_available}
          disabled={saving}
          onChange={e => saveProduct(p.id, { is_available: e.target.checked })}
        />
      </label>
    )}),
    createColumn({ key: 'actions', header: tr('Actions'), cell: (p) => (
      <div className="flex gap-1">
        <button onClick={() => setProduct(p)} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs'} title={tr('Edit')}><Pencil className="w-3.5 h-3.5" /></button>
        <button onClick={async () => { if (await confirmAction({ title: tr('Delete Product'), text: tr('Delete {name}? This cannot be undone.', { name: p.name }), confirmText: tr('Delete'), variant: 'destructive' })) { try { await api.adminShopDeleteProduct(p.id); notifySuccess(tr('Product deleted')); setTick(t => t + 1); } catch {} }}} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs text-red-600 hover:bg-red-50'} title={tr('Delete')}><Trash2 className="w-3.5 h-3.5" /></button>
      </div>
    )}),
  ], [saveProduct, saving, tick]);

  const catalogueFilterFields = useMemo(() => [
    { key: 'category_id', label: tr('Category'), filterType: 'select', options: [{ value: '', label: tr('All') }, ...categories.map(c => ({ value: c.id, label: c.name }))] },
    { key: 'is_available', label: tr('Availability'), filterType: 'select', options: [
      { value: '', label: tr('All') },
      { value: 'true', label: tr('Available') },
      { value: 'false', label: tr('Hidden') },
    ]},
    { key: 'track_stock', label: tr('Track Stock'), filterType: 'select', options: [
      { value: '', label: tr('All') },
      { value: 'true', label: tr('Yes') },
      { value: 'false', label: tr('No') },
    ]},
  ], [categories]);

  const fetchCatalogue = useCallback(async (params) => {
    if (!catalogueStore) return { data: { categories: [], products: [] }, pagination: { total: 0, totalPages: 1, page: 1, limit: 50 } };
    const res = await api.adminShopCatalogue(catalogueStore.id, params);
    setCategories(res.categories ?? []);
    return {
      data: (res.products ?? res.data?.products ?? []).map(product => ({
        ...product, category: product.category ?? res.categories?.find(c => c.id === product.category_id),
      })),
      pagination: res.pagination || { total: res.total || 0, totalPages: res.totalPages || 1, page: res.page || 1, limit: res.limit || 50 },
    };
  }, [catalogueStore]);

  const orderColumns = useMemo(() => [
    createColumn({ key: 'details', card: 'action', header: tr('Order'), sortable: false, cell: o => (
      <button type="button" aria-expanded={expandedCode === o.order_code}
        className="font-bold underline" onClick={() => toggleOrder(o.order_code)}>
        {expandedCode === o.order_code ? tr('Hide') : tr('Details')}
      </button>
    ) }),
    createColumn({ key: 'orderCode', card: 'wide', header: tr('Code'), cell: (o) => <code className="font-mono text-xs">{o.order_code}</code> }),
    createColumn({ key: 'merchant', card: 'title', header: tr('Store'), cell: (o) => o.merchant?.name || '—' }),
    createColumn({ key: 'customer', header: tr('Customer'), cell: (o) => o.customer?.name || '—' }),
    createColumn({ key: 'status', header: tr('Status'), cell: (o) => <StatusBadge status={o.status} /> }),
    createColumn({ key: 'paymentStatus', card: 'wide', header: tr('Payment'), cell: (o) => (
      <div className="flex flex-wrap items-center gap-2">
        {o.proofUrl ? <span className="text-xs font-bold text-amber-800">{tr('Proof submitted')}</span> : <PaymentBadge status={o.payment_status} />}
        <PaymentProof order={o} />
      </div>
    ) }),
    createColumn({ key: 'itemsCount', header: tr('Items'), cell: (o) => o.items?.reduce((sum, item) => sum + Number(item.quantity ?? item.qty ?? 1), 0) ?? 0 }),
    createColumn({ key: 'total', header: tr('Total'), cell: (o) => <span className="tabular-nums font-medium">{fmtSAR(o.total)}</span> }),
    createColumn({ key: 'createdAt', header: tr('Created'), cell: (o) => new Date(o.created_at).toLocaleString(LOCALE) }),
  ], [expandedCode, toggleOrder]);

  const orderFilterFields = useMemo(() => [
    { key: 'status', label: tr('Status'), filterType: 'select', options: [
      { value: '', label: tr('All') },
      { value: 'pending', label: tr('Pending') },
      { value: 'accepted', label: tr('Accepted') },
      { value: 'packing', label: tr('Packing') },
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
    const res = await api.adminShopOrders(params);
    return {
      data: (res.orders || res.data || []).map(o => ({
        ...o,
        orderCode: o.orderCode ?? o.order_code,
        order_code: o.orderCode ?? o.order_code,
        payment_status: o.paymentStatus ?? o.payment_status,
        payment_method: o.paymentMethod ?? o.payment_method,
        created_at: o.createdAt ?? o.created_at,
        driver: o.driverId ? { name: o.riderName || tr('Assigned') } : o.driver,
        merchant: o.store ? { name: o.store } : o.merchants,
        customer: o.customer ?? { name: o.customerName },
      })),
      pagination: res.pagination || { total: res.total || 0, totalPages: res.totalPages || 1, page: res.page || 1, limit: res.limit || 25 },
    };
  }, []);

  const inventoryColumns = useMemo(() => [
    createColumn({ key: 'name', card: 'title', header: tr('Product'), cell: (p) => <strong>{p.name}</strong> }),
    createColumn({ key: 'merchantName', header: tr('Store'), cell: (p) => p.merchantName || '—' }),
    createColumn({ key: 'stockQuantity', header: tr('Stock'), cell: (p) => (
      <span className={`tabular-nums font-medium ${p.isLowStock ? 'text-red-600' : ''}`}>
        {p.stockQuantity}
      </span>
    )}),
    createColumn({ key: 'lowStockThreshold', header: tr('Low Threshold'), cell: (p) => p.lowStockThreshold }),
    createColumn({ key: 'trackStock', header: 'Track', cell: (p) => p.trackStock ? 'Yes' : 'No' }),
    createColumn({ key: 'isAvailable', header: 'Available', cell: (p) => p.isAvailable ? 'Yes' : 'No' }),
    createColumn({ key: 'price', header: tr('Price'), cell: (p) => <span className="tabular-nums">{fmtSAR(p.price)}</span> }),
    createColumn({ key: 'netPrice', header: tr('Net Price'), cell: (p) => p.netPrice ? fmtSAR(p.netPrice) : '—' }),
  ], []);

  const [stores, setStores] = useState([]);
  useEffect(() => {
    if (activeTab !== 'inventory' && activeTab !== 'catalogue') return;
    let active = true;
    async function loadStores() {
      const all = [];
      for (let page = 1; active; page++) {
        const res = await api.adminShopStores({ page, limit: 200, sortBy: 'name', sortOrder: 'asc' });
        all.push(...res.data);
        if (page >= res.pagination.totalPages) break;
      }
      if (active) setStores(all);
    }
    loadStores().catch(() => { if (active) notifyError(tr('Could not load the store list')); });
    return () => { active = false; };
  }, [activeTab]);

  const inventoryFilterFields = useMemo(() => [
    { key: 'merchantId', label: tr('Store'), filterType: 'select', options: [{ value: '', label: tr('All') }, ...stores.map(s => ({ value: s.id, label: s.name }))] },
    { key: 'lowStockOnly', label: tr('Low Stock Only'), filterType: 'select', options: [
      { value: '', label: tr('All') },
      { value: 'true', label: tr('Yes') },
      { value: 'false', label: tr('No') },
    ]},
  ], [stores]);

  const fetchInventory = useCallback(async (params) => {
    const res = await api.adminShopInventory(params);
    return {
      data: res.products ?? res.data ?? [],
      pagination: res.pagination || { total: res.total || 0, totalPages: res.totalPages || 1, page: res.page || 1, limit: res.limit || 50 },
    };
  }, []);

  const refundColumns = useMemo(() => [
    createColumn({ key: 'orderCode', card: 'wide', header: tr('Code'), cell: (r) => <code className="font-mono text-xs">{r.orderCode}</code> }),
    createColumn({ key: 'store', card: 'title', header: tr('Store'), cell: (r) => r.store || '—' }),
    createColumn({ key: 'customer', header: tr('Customer'), cell: (r) => r.customer || '—' }),
    createColumn({ key: 'total', header: tr('Amount'), cell: (r) => <span className="tabular-nums font-medium text-red-600">{fmtSAR(r.total)}</span> }),
    createColumn({ key: 'reason', card: 'wide', header: tr('Reason'), cell: (r) => r.reason || '—' }),
    createColumn({ key: 'cancelledBy', header: tr('Cancelled By'), cell: (r) => r.cancelledBy || '—' }),
    createColumn({ key: 'cancelledAt', header: tr('Date'), cell: (r) => r.cancelledAt ? new Date(r.cancelledAt).toLocaleString(LOCALE) : '—' }),
    createColumn({ key: 'actions', header: tr('Action'), cell: (r) => (
      <button onClick={async () => { if (await confirmAction({ title: tr('Process Refund'), text: tr('Refund {total} for order {orderCode}?', { total: fmtSAR(r.total), orderCode: r.orderCode }), confirmText: tr('Refund'), variant: 'destructive' })) { setBusyId(r.orderCode); try { await api.adminShopRefund(r.orderCode); notifySuccess(tr('Refund processed')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === r.orderCode} className={btnGhost + ' !py-1.5 !px-2.5 !text-xs text-red-600 hover:bg-red-50'} title={tr('Process Refund')}>
        <Undo2 className="w-3.5 h-3.5" />
      </button>
    )}),
  ], []);

  const fetchRefunds = useCallback(async (params) => {
    const res = await api.adminShopRefunds(params);
    return {
      data: (res.data || res.refunds || []).map(r => ({
        ...r,
        orderCode: r.orderCode || r.order_code,
        store: r.store,
        customer: r.customer,
      })),
      pagination: res.pagination || { total: res.total || 0, totalPages: res.totalPages || 1, page: res.page || 1, limit: res.limit || 25 },
    };
  }, []);

  const renderStoreExpanded = (row) => (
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
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Store')}</p><p>{row.merchant?.name || '—'}</p></div>
        <div><p className="text-xs text-brand-grey uppercase tracking-wider">{tr('Driver')}</p><p>{row.driver?.name || tr('Unassigned')}</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <PaymentProof order={row} />
        {row.status === 'pending' && (row.payment_method === 'cash' || row.payment_status === 'paid') && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Accept Order'), text: tr('Accept this order on behalf of the store?'), confirmText: tr('Accept') })) { setBusyId(row.order_code); try { await api.adminShopAcceptOrder(row.order_code); notifySuccess(tr('Order accepted')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnPrimary + ' !text-xs'}><Check className="w-3.5 h-3.5 me-1" /> {tr('Accept')}</button>
        )}
        {row.status === 'pending' && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Reject Order'), text: tr('Reject this order? The customer will be notified.'), confirmText: tr('Reject'), variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminShopRejectOrder(row.order_code, 'Rejected by admin'); notifySuccess(tr('Order rejected')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><X className="w-3.5 h-3.5 me-1" /> {tr('Reject')}</button>
        )}
        {row.payment_status === 'awaiting' && row.payment_method !== 'cash' && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Verify Payment'), text: tr('Mark payment as verified?'), confirmText: tr('Verify') })) { setBusyId(row.order_code); try { await api.adminShopVerifyPayment(row.order_code); notifySuccess(tr('Payment verified')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnPrimary + ' !text-xs'}><ShieldCheck className="w-3.5 h-3.5 me-1" /> {tr('Verify')}</button>
        )}
        {row.payment_status === 'awaiting' && row.payment_method !== 'cash' && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Reject Payment'), text: tr('Reject this payment proof?'), confirmText: tr('Reject'), variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminShopRejectPayment(row.order_code, 'Rejected by admin'); notifySuccess(tr('Payment rejected')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><ShieldX className="w-3.5 h-3.5 me-1" /> {tr('Reject Payment')}</button>
        )}
        {['accepted', 'packing', 'ready'].includes(row.status) && !row.driver && (
          <button onClick={() => setViewingOrder(row)} className={btnGhost + ' !text-xs'}><Bike className="w-3.5 h-3.5 me-1" /> {tr('Assign Driver')}</button>
        )}
        {['accepted', 'packing', 'ready', 'out_for_delivery'].includes(row.status) && (
          <button onClick={async () => { const next = { accepted: 'packing', packing: 'ready', ready: 'out_for_delivery', out_for_delivery: 'delivered' }[row.status]; if (next) { setBusyId(row.order_code); try { await api.adminShopOrderStatus(row.order_code, next); notifySuccess(tr('Order status updated to {next}', { next: isRTL ? shopStatusMeta(next).label : next })); setTick(t => t + 1); } catch {} finally { setBusyId(null); } } }} disabled={busyId === row.order_code} className={btnPrimary + ' !text-xs'}><RotateCcw className="w-3.5 h-3.5 me-1" /> {tr('Advance')}</button>
        )}
        {['pending', 'accepted', 'packing', 'ready'].includes(row.status) && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Cancel Order'), text: tr('Cancel this order? This will refund the customer if paid.'), confirmText: tr('Cancel'), variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminShopCancelOrder(row.order_code, 'Cancelled by admin'); notifySuccess(tr('Order cancelled')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><Trash2 className="w-3.5 h-3.5 me-1" /> {tr('Cancel')}</button>
        )}
        {['cancelled', 'rejected'].includes(row.status) && row.payment_status === 'paid' && (
          <button onClick={async () => { if (await confirmAction({ title: tr('Refund Order'), text: tr('Refund {total} to the customer?', { total: fmtSAR(row.total) }), confirmText: tr('Refund'), variant: 'destructive' })) { setBusyId(row.order_code); try { await api.adminShopRefund(row.order_code); notifySuccess(tr('Refund processed')); setTick(t => t + 1); } catch {} finally { setBusyId(null); } }}} disabled={busyId === row.order_code} className={btnGhost + ' !text-xs text-red-600 hover:bg-red-50'}><Undo2 className="w-3.5 h-3.5 me-1" /> {tr('Refund')}</button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {hoursStore && <AdminActionDialog title={`${tr('Store hours for')} ` + hoursStore.name} close={() => { setHoursStore(null); setTick(n => n + 1); }}>
        <StoreHoursEditor load={() => api.adminShopHours(hoursStore.id)}
          save={hours => api.adminShopSetHours(hoursStore.id, hours)}
          setAccepting={accepting => api.adminShopSetAccepting(hoursStore.id, accepting)} />
      </AdminActionDialog>}
      {product && <AdminActionDialog title={tr('Edit product')} close={() => setProduct(null)}>
        <form className="space-y-3" onSubmit={event => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const changes = { name: form.get('name').trim(), price: Number(form.get('price')) };
          if (product.track_stock) changes.stock_quantity = Number(form.get('stock'));
          saveProduct(product.id, changes);
        }}>
          <label className="block">{tr('Name')}<input className={inputClass} name="name" required maxLength={200} defaultValue={product.name} /></label>
          <label className="block">{tr('Price (SAR)')}<input className={inputClass} name="price" type="number" required min="0.01" step="0.01" defaultValue={product.price} /></label>
          {product.track_stock && <label className="block">{tr('Stock')}<input className={inputClass} name="stock" type="number" required min="0" defaultValue={product.stock_quantity} /></label>}
          <button className={btnPrimary} disabled={saving}>{tr('Save product')}</button>
        </form>
      </AdminActionDialog>}
      {viewingOrder && <AssignDriverDialog code={viewingOrder.order_code}
        assign={api.adminShopAssignDriver} close={() => setViewingOrder(null)}
        saved={() => { setViewingOrder(null); setTick(n => n + 1); }} />}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" data-tick={tick}>
        <Stat label={tr('Stores')} value={overview?.stores ?? "—"} icon={Store} />
        <Stat label={tr('Live Orders')} value={overview?.liveOrders ?? "—"} onClick={() => showList('orders', 'live')} tone="orange" accent icon={ClipboardList} />
        <Stat label={tr('Payments to Verify')} value={overview?.paymentsToVerify ?? "—"} onClick={() => showList('orders', 'review')} icon={ShieldCheck} />
        <Stat label={tr('Refunds Owed')} onClick={() => showList('refunds')} value={overview?.refundsOwed ?? "—"} tone="red" icon={Undo2} />
        <Stat onClick={() => showList('inventory', 'outOfStock')} label={tr('Out of Stock')} value={overview?.outOfStockProducts ?? "—"} tone="red" icon={AlertTriangle} />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:-mx-5 sm:px-5 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 xl:mx-0 xl:px-0 no-scrollbar">
        {SECTIONS.map((t) => (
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

      {activeTab === 'stores' && (
        <div className="flex justify-end">
          <button type="button" className={btnPrimary} onClick={() => setOnboarding({ business: null })}>{tr('Add store')}</button>
        </div>
      )}
      {activeTab === 'stores' && (
        <DataTable
          key={`stores-${tick}`}
          columns={storeColumns}
          fetchFn={fetchStores}
          rowKey="id"
          serverSide={true}
          initialPage={1}
          initialLimit={25}
          initialSortBy="created_at"
          initialSortOrder="desc"
          initialFilters={{}}
          showExport={true}
          exportFilename="stores"
          maxHeight="70vh"
          emptyMessage={tr('No stores found')}
          emptyIcon={Store}
          expandable={true}
          renderExpanded={renderStoreExpanded}
        />
      )}

      {activeTab === 'catalogue' && (
        <div className="space-y-3">
          <select aria-label={tr('Select a store')} className={inputClass} value={catalogueStore?.id ?? ''}
            onChange={event => setCatalogueStore(stores.find(s => s.id === event.target.value) ?? null)}>
            <option value="">{tr('Select a store')}</option>
            {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {catalogueStore && (
            <div className="flex items-center gap-3 p-3 bg-brand-surface/50 rounded-xl">
              <PackageIcon className="w-5 h-5 text-brand-orange" />
              <div className="flex-1">
                <p className="font-semibold">{catalogueStore.name}</p>
                <p className="text-sm text-brand-grey">{tr('Managing products and net prices')}</p>
              </div>
              <button onClick={() => { setActiveTab('stores'); setCatalogueStore(null); }} className={btnGhost + ' !text-xs'}><X className="w-3.5 h-3.5" /> {tr('Close')}</button>
            </div>
          )}
          {catalogueStore ? (
            <DataTable
              columns={catalogueColumns}
              key={catalogueStore.id}
              refreshKey={tick}
              fetchFn={fetchCatalogue}
              rowKey="id"
              serverSide={true}
              initialPage={1}
              initialLimit={50}
              initialSortBy="name"
              initialSortOrder="asc"
              initialFilters={{}}
              showExport={true}
              exportFilename="catalogue"
              filterFields={catalogueFilterFields}
              maxHeight="70vh"
              emptyMessage={tr('No products found')}
              emptyIcon={PackageIcon}
            />
          ) : (
            <EmptyState
              icon={PackageIcon}
              title={tr('Select a store')}
              desc={tr('Choose a store above to manage its products and net prices.')}
            />
          )}
        </div>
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
          exportFilename="shop-orders"
          filterFields={orderFilterFields}
          maxHeight="70vh"
          emptyMessage={tr('No orders found')}
          emptyIcon={Inbox}
          expandable={true}
          renderExpanded={renderOrderExpanded}
        />
      )}

      {activeTab === 'inventory' && (
        <DataTable
          columns={inventoryColumns}
          key={scope}
          fetchFn={fetchInventory}
          rowKey="id"
          serverSide={true}
          initialPage={1}
          initialLimit={50}
          initialSortBy="stock_quantity"
          initialSortOrder="asc"
          initialFilters={scope ? { [scope]: true } : {}}
          showExport={true}
          exportFilename="inventory"
          filterFields={inventoryFilterFields}
          maxHeight="70vh"
          emptyMessage={tr('No inventory items found')}
          emptyIcon={Boxes}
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
          exportFilename="shop-refunds"
          maxHeight="70vh"
          emptyMessage={tr('No refunds pending')}
          emptyIcon={Undo2}
        />
      )}

      {activeTab === 'settlement' && (
        <SettlementTab onRefresh={() => setTick(t => t + 1)} />
      )}

      {editingStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90dvh] overflow-auto bg-white rounded-2xl shadow-xl animate-in fade-in zoom-in-95">
            <div className="sticky top-0 bg-white border-b border-brand-border p-4 rounded-t-2xl flex items-center justify-between">
              <h2 className="text-lg font-semibold">{tr('Edit Store')}</h2>
              <button onClick={() => setEditingStore(null)} className="p-2 rounded-lg hover:bg-brand-surface"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={async (e) => { e.preventDefault(); if (storeForm.is_active && (!Number.isFinite(Number(storeForm.lat)) || !Number.isFinite(Number(storeForm.lng)) || storeForm.lat === null || storeForm.lng === null || storeForm.lat === '' || storeForm.lng === '')) { notifyError(tr('Set the real store latitude and longitude before activating it.')); return; } setStoreFormBusy(true); try { await api.adminShopUpdateStore(editingStore.id, { ...storeForm, lat: storeForm.lat === '' ? null : Number(storeForm.lat), lng: storeForm.lng === '' ? null : Number(storeForm.lng), badge: storeForm.badge || null }); notifySuccess(tr('Store updated')); setEditingStore(null); setTick(t => t + 1); } catch (err) { notifyError(err.details?.length ? err.details.map(detail => typeof detail === 'string' ? detail : JSON.stringify(detail)).join('; ') : err.message); } finally { setStoreFormBusy(false); }}} className="p-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={tr('Name')}><input value={storeForm.name} onChange={(e) => setStoreForm(f => ({ ...f, name: e.target.value }))} className={inputClass} required /></Field>
                <Field label={tr('Category')}><input value={storeForm.cuisine_type} onChange={(e) => setStoreForm(f => ({ ...f, cuisine_type: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Description')} colSpan={2}><textarea value={storeForm.description} onChange={(e) => setStoreForm(f => ({ ...f, description: e.target.value }))} className={inputClass} rows={3} /></Field>
                <Field label={tr('Address')} colSpan={2}><input value={storeForm.address} onChange={(e) => setStoreForm(f => ({ ...f, address: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Street')}><input value={storeForm.street} onChange={(e) => setStoreForm(f => ({ ...f, street: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Building #')}><input value={storeForm.building_number} onChange={(e) => setStoreForm(f => ({ ...f, building_number: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Latitude')}><input type="number" step="any" value={storeForm.lat} onChange={(e) => setStoreForm(f => ({ ...f, lat: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Longitude')}><input type="number" step="any" value={storeForm.lng} onChange={(e) => setStoreForm(f => ({ ...f, lng: e.target.value }))} className={inputClass} /></Field>
                <Field label={tr('Credit Limit')}><input type="number" value={storeForm.credit_limit} onChange={(e) => setStoreForm(f => ({ ...f, credit_limit: Number(e.target.value) }))} className={inputClass} /></Field>
                <Field label={tr('Active')}><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={storeForm.is_active} onChange={(e) => setStoreForm(f => ({ ...f, is_active: e.target.checked }))} /> {tr('Yes')}</label></Field>
                <Field label={tr('Featured')}><label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={storeForm.is_featured} onChange={(e) => setStoreForm(f => ({ ...f, is_featured: e.target.checked }))} /> {tr('Yes')}</label></Field>
                <Field label={tr('Badge')}><input value={storeForm.badge} onChange={(e) => setStoreForm(f => ({ ...f, badge: e.target.value }))} className={inputClass} placeholder={tr('e.g. Popular, New')} /></Field>
              </div>
              <div className="pt-4 border-t border-brand-border flex justify-end gap-2">
                <button type="button" onClick={() => setEditingStore(null)} className={btnGhost}>{tr('Cancel')}</button>
                <button type="submit" disabled={storeFormBusy} className={btnPrimary}><Spinner className="w-4 h-4" /> {tr('Save')}</button>
              </div>
            </form>
          </div>
        </div>
      )}


      {editingOwner && (
        <OwnerDetailsDialog business={editingOwner} onClose={() => setEditingOwner(null)}
          onSaved={() => { setEditingOwner(null); setTick(t => t + 1); }} />
      )}

      {onboarding && (
        <MerchantOnboarding vertical="shop" initial={onboarding.business}
          onClose={() => setOnboarding(null)} onRefresh={() => setTick(t => t + 1)} />
      )}
    </div>
  );
}
