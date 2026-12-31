import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CategoryFilter from './CategoryFilter';
import {
  Edit3,
  Plus,
  Store,
  Trash2,
  ShoppingBag,
  UtensilsCrossed,
  LayoutList,
  TrendingUp,
  Clock,
  CheckCircle2,
  Wallet,
  MapPin,
  ImageIcon,
  BarChart3,
  X,
  UploadCloud,
} from 'lucide-react';
import { api } from '../lib/api';
import { useBroadcast } from '../lib/useBroadcast';
import { realtimeEnabled } from '../lib/gatewayClient';
import { startUrgentAlert, acknowledgeUrgentAlert, playAlert } from '../lib/alertSound';
import { foodStatusMeta, fmtSAR } from '../lib/constants';
import { confirmAction, notifySuccess } from '../lib/notify';
import { uploadProofFile } from '../lib/gatewayClient';
import {
  LOGO_ACCEPT,
  LOGO_FORMATS_HINT,
  MENU_IMAGE_ACCEPT,
  MENU_IMAGE_FORMATS_HINT,
  validateLogoFile,
  validateMenuImageFile,
} from '../lib/uploadFiles';
import { Badge, Field, Spinner, btnGhost, btnPrimary, inputClass } from '../components/ui';
import StoreHoursEditor from '../components/StoreHoursEditor';
import LocationPicker from '../components/LocationPicker';
import { MERCHANT_NAV } from './MerchantLayout';
import NewOrderAlertBar from '../components/NewOrderAlertBar';
import ControlLayout from '../components/ControlLayout';
import MerchantOrders from './MerchantOrders';
import CatalogReview from './CatalogReview';
import './restaurant.css';
import { tr } from '../../lib/i18n.js';

const restaurantGroups = {
  Kitchen: ['overview', 'orders'],
  Catalogue: ['menu', 'categories'],
  Restaurant: ['business'],
};



const FOOD_MARGIN_MEAL = 5;
const FOOD_MARGIN_DRINK = 3;

const emptyBusiness = {
  name: '',
  cuisine_type: '',
  description: '',
  logo_url: '',
  address: '',
  street: '',
  building_number: '',
  lat: '',
  lng: '',
};

const emptyCategory = { name: '', sort_order: 0, is_active: true };
const emptyItem = {
  category_id: '',
  name: '',
  description: '',
  price: '',
  item_type: 'meal_package',
  image_url: '',
  is_available: true,
};

function Panel({ className = '', children }) {
  return (
    <div
      className={`rp-panel bg-white rounded-[1.25rem] border border-black/[0.04] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_40px_-20px_rgba(15,23,42,0.12)] ${className}`}
    >
      {children}
    </div>
  );
}

function SectionHeader({ title, subtitle, action }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
      <div>
        <h2 className="text-lg font-black text-brand-black">{title}</h2>
        {subtitle && <p className="text-sm text-brand-grey mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function EmptyState({ icon: Icon, title, message }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 min-h-[220px]">
      <div className="w-14 h-14 rounded-2xl bg-brand-surface text-brand-grey flex items-center justify-center mb-4">
        <Icon className="w-7 h-7" />
      </div>
      <p className="font-bold text-brand-dark">{title}</p>
      <p className="text-sm text-brand-grey mt-1 max-w-sm">{message}</p>
    </div>
  );
}

function IconAction({ label, onClick, danger = false, children }) {
  return (
    <button
      type="button"
      title={label}
      onClick={onClick}
      className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer ${
        danger
          ? 'border-red-100 text-red-500 hover:bg-red-50 hover:border-red-200'
          : 'border-brand-border text-brand-grey hover:text-brand-orange hover:border-brand-orange/30 hover:bg-brand-orange/5'
      }`}
    >
      {children}
    </button>
  );
}

function StatCard({ icon: Icon, label, value, tone }) {
  return (
    <div className={'ac-panel ac-metric ' + tone}>
      <span><i><Icon size={18} /></i>{label}</span>
      <strong>{value ?? '\u2014'}</strong>
    </div>
  );
}

function toBusinessForm(merchant) {
  return {
    name: merchant?.name || '',
    cuisine_type: merchant?.cuisineType || '',
    description: merchant?.description || '',
    logo_url: merchant?.logoUrl || '',
    address: merchant?.address || '',
    street: merchant?.street || '',
    building_number: merchant?.buildingNumber || '',
    lat: merchant?.lat ?? '',
    lng: merchant?.lng ?? '',
  };
}

function businessPayload(form) {
  return {
    name: form.name.trim(),
    cuisine_type: form.cuisine_type.trim() || null,
    description: form.description.trim() || null,
    logo_url: form.logo_url.trim() || null,
    address: form.address.trim() || null,
    street: form.street.trim() || null,
    building_number: form.building_number.trim() || null,
    lat: form.lat === '' ? null : Number(form.lat),
    lng: form.lng === '' ? null : Number(form.lng),
  };
}

function itemPayload(form) {
  return {
    category_id: form.category_id || null,
    name: form.name.trim(),
    description: form.description.trim() || null,
    price: Number(form.price),
    item_type: form.item_type,
    image_url: form.image_url.trim() || null,
    is_available: !!form.is_available,
  };
}

function OverviewTab({ merchant, analytics, categories, items, navigate }) {
  const summary = analytics?.summary;
  const breakdown = analytics?.statusBreakdown || [];
  const maxCount = Math.max(1, ...breakdown.map((b) => b.count));
  const creditUsed = summary?.creditUsed ?? merchant?.creditUsed ?? 0;
  const creditLimit = summary?.creditLimit ?? merchant?.creditLimit ?? 300;
  const creditPct = Math.min(100, (creditUsed / creditLimit) * 100);

  return (
    <div className="space-y-6">
      {merchant && (
        <section className="rp-identity">
          <div className="rp-logo">
            {merchant.logoUrl ? <img src={merchant.logoUrl} alt="" /> : <Store size={30} />}
          </div>
          <div className="min-w-0">
            <h2>{merchant.name}</h2>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              {merchant.cuisineType && <span>{merchant.cuisineType}</span>}
              <Badge tone={merchant.isActive ? 'green' : 'amber'}>
                {merchant.isActive ? tr('Listed') : tr('Pending listing')}
              </Badge>
              {merchant.status && <Badge tone={merchant.status === 'active' ? 'green' : 'red'}><span className="capitalize">{tr(merchant.status)}</span></Badge>}
            </div>
            {merchant.address && <p><MapPin size={15} />{merchant.address}</p>}
          </div>
          <div className="rp-shortcuts">
            <button onClick={() => navigate('orders')}><ShoppingBag size={17} />{tr('Orders')}
              {summary?.pendingOrders > 0 && <b>{tr('{pendingOrders} new', { pendingOrders: summary.pendingOrders })}</b>}
            </button>
            <button onClick={() => navigate('menu')}><UtensilsCrossed size={17} />{tr('Manage menu')}</button>
          </div>
        </section>
      )}

      <div className="ac-dashboard">
        <div className="ac-metrics">
          <StatCard icon={ShoppingBag} label={tr('Total orders')} value={summary?.totalOrders} tone="charcoal" />
          <StatCard icon={Clock} label={tr('Active orders')} value={summary?.activeOrders} tone="orange" />
          <StatCard icon={CheckCircle2} label={tr('Delivered')} value={summary?.deliveredOrders} tone="red" />
          <StatCard icon={TrendingUp} label={tr('Delivered value')} value={summary && fmtSAR(summary.orderVolume)} tone="rust" />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Panel className="p-5 md:p-6 min-h-[320px] flex flex-col">
          <SectionHeader
            title={tr('Order status')}
            subtitle={summary && String(summary.todayOrders) + ` ${tr('orders placed today')}`}
          />
          {breakdown.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title={summary ? tr('No orders yet') : tr('Order totals unavailable')}
              message={summary ? tr('Order counts will appear here when customers start ordering.') : ""}
            />
          ) : (
            <div className="space-y-4 flex-1">
              {breakdown.map(({ status, count }) => {
                const meta = foodStatusMeta(status);
                return (
                  <div key={status}>
                    <div className="flex items-center justify-between text-sm mb-2">
                      <span className="font-bold text-brand-dark">{meta.label}</span>
                      <span className="text-brand-grey font-semibold tabular-nums">{count}</span>
                    </div>
                    <div className="h-3 rounded-full bg-brand-surface overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-brand-orange to-brand-red transition-all"
                        style={{ width: `${(count / maxCount) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel className="p-5 md:p-6 min-h-[320px]">
          <SectionHeader title={tr('Restaurant snapshot')} subtitle={tr('Menu inventory and platform credit')} />
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="p-4 rounded-2xl bg-brand-surface border border-black/[0.03]">
              <div className="flex items-center gap-2 text-brand-orange mb-2">
                <UtensilsCrossed className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-wide">{tr('Items')}</span>
              </div>
              <div className="text-2xl font-black text-brand-black tabular-nums">{items.length}</div>
            </div>
            <div className="p-4 rounded-2xl bg-brand-surface border border-black/[0.03]">
              <div className="flex items-center gap-2 text-brand-orange mb-2">
                <LayoutList className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-wide">{tr('Categories')}</span>
              </div>
              <div className="text-2xl font-black text-brand-black tabular-nums">{categories.length}</div>
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-brand-surface border border-black/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 text-brand-orange">
                <Wallet className="w-4 h-4" />
                <span className="text-sm font-bold text-brand-dark">{tr('Platform credit')}</span>
              </div>
              <span className="text-sm font-black text-brand-black tabular-nums">
                {fmtSAR(creditUsed)} / {fmtSAR(creditLimit)}
              </span>
            </div>
            <div className="h-3 rounded-full bg-white overflow-hidden border border-black/[0.04]">
              <div className="h-full rounded-full bg-brand-orange transition-all" style={{ width: `${creditPct}%` }} />
            </div>
            <p className="text-xs text-brand-grey mt-2">
              {tr('{creditRemaining} remaining before limit', { creditRemaining: fmtSAR(summary?.creditRemaining ?? Math.max(0, creditLimit - creditUsed)) })}
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function MenuTab({
  items,
  categories,
  activeCategories,
  itemForm,
  setItemForm,
  editingItemId,
  setEditingItemId,
  showForm,
  setShowForm,
  saving,
  saveItem,
  editItem,
  removeItem,
}) {
  const itemImageInputRef = useRef(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const categoryOptions = categories.map((category) => ({
    value: category.id,
    label: category.name,
    count: items.filter((item) => item.category_id === category.id).length,
  })).filter((category) => category.count > 0);
  const uncategorizedCount = items.filter((item) => !item.category_id || !categories.some((category) => category.id === item.category_id)).length;
  if (uncategorizedCount) categoryOptions.push({ value: 'uncategorized', label: tr('Uncategorized'), count: uncategorizedCount });
  const visibleItems = selectedCategory === 'all' ? items : items.filter((item) =>
    selectedCategory === 'uncategorized'
      ? !item.category_id || !categories.some((category) => category.id === item.category_id)
      : item.category_id === selectedCategory);

  function openNew() {
    setEditingItemId(null);
    setItemForm(emptyItem);
    setImageError(null);
    setShowForm(true);
  }

  function cancelForm() {
    setEditingItemId(null);
    setItemForm(emptyItem);
    setImageError(null);
    setShowForm(false);
  }

  async function handleItemImageFile(file) {
    if (!file) return;
    setImageError(null);

    const check = validateMenuImageFile(file);
    if (!check.ok) {
      setImageError(check.error);
      return;
    }

    setUploadingImage(true);
    try {
      const signed = await api.merchantMenuItemImageSignedUrl({
        file_name: file.name,
        mime_type: check.mimeType,
      });
      if (file.size > signed.maxBytes) {
        throw new Error(tr('Image must be {maxBytes} MB or smaller.', { maxBytes: Math.floor(signed.maxBytes / 1024 / 1024) }));
      }
      await uploadProofFile(signed.bucket, signed.path, signed.token, file);
      const data = await api.merchantMenuItemImageConfirm({
        path: signed.path,
        size_bytes: file.size,
      });
      setItemForm((f) => ({ ...f, image_url: data.imageUrl }));
    } catch (err) {
      setImageError(err.message);
    } finally {
      setUploadingImage(false);
    }
  }

  function handleRemoveItemImage() {
    setImageError(null);
    setItemForm((f) => ({ ...f, image_url: '' }));
  }

  return (
    <div className="space-y-5">
      <Panel className="p-5 md:p-6">
        <SectionHeader
          title={tr('Menu items ({length})', { length: items.length })}
          subtitle={tr('Manage what customers can order from your restaurant')}
          action={
            !showForm && (
              <button type="button" onClick={openNew} className={btnPrimary + ' !py-2.5 !px-4'}>
                <Plus className="w-4 h-4" /> {tr('Add item')}
              </button>
            )
          }
        />

        {showForm && (
          <div className="mb-6 p-4 md:p-5 rounded-2xl bg-brand-surface border border-brand-border/80">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h3 className="font-black text-brand-black">{editingItemId ? tr('Edit menu item') : tr('New menu item')}</h3>
              <button type="button" onClick={cancelForm} className={btnGhost + ' !py-2 !px-3'} aria-label={tr('Close form')}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                const ok = await saveItem(e);
                if (ok) setShowForm(false);
              }}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <Field label={tr('Item name *')}>
                <input className={inputClass} value={itemForm.name} onChange={(e) => setItemForm((f) => ({ ...f, name: e.target.value }))} required />
              </Field>
              <Field label={tr('Category')}>
                <select className={inputClass} value={itemForm.category_id} onChange={(e) => setItemForm((f) => ({ ...f, category_id: e.target.value }))}>
                  <option value="">{tr('No category')}</option>
                  {activeCategories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </Field>
              <Field label={tr('Price (SAR) *')}>
                <input type="number" step="0.01" min="0.01" className={inputClass} value={itemForm.price} onChange={(e) => setItemForm((f) => ({ ...f, price: e.target.value }))} required />
              </Field>
              <Field label={tr('Item type *')}>
                <select className={inputClass} value={itemForm.item_type} onChange={(e) => setItemForm((f) => ({ ...f, item_type: e.target.value }))}>
                  <option value="meal_package">{tr('Meal / package (+SAR {FOOD_MARGIN_MEAL} margin)', { FOOD_MARGIN_MEAL })}</option>
                  <option value="drink_dessert_addon">{tr('Drink / add-on (+SAR {FOOD_MARGIN_DRINK} margin)', { FOOD_MARGIN_DRINK })}</option>
                </select>
              </Field>
              <div className="md:col-span-2">
                <Field label={tr('Item image')}>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="w-20 h-20 rounded-2xl border border-brand-border bg-brand-surface flex items-center justify-center overflow-hidden shrink-0">
                      {itemForm.image_url ? (
                        <img src={itemForm.image_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-brand-orange/50" />
                      )}
                    </div>
                    <div className="space-y-2 min-w-0">
                      <input
                        ref={itemImageInputRef}
                        type="file"
                        accept={MENU_IMAGE_ACCEPT}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          handleItemImageFile(file);
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => itemImageInputRef.current?.click()}
                          disabled={uploadingImage || saving}
                          className={`${btnPrimary} !py-2 !px-4 text-sm inline-flex items-center gap-2`}
                        >
                          {uploadingImage ? (
                            <Spinner className="!border-white/40 !border-t-white" />
                          ) : (
                            <>
                              <UploadCloud className="w-4 h-4" />
                              {itemForm.image_url ? tr('Replace image') : tr('Upload image')}
                            </>
                          )}
                        </button>
                        {itemForm.image_url && (
                          <button
                            type="button"
                            onClick={handleRemoveItemImage}
                            disabled={uploadingImage || saving}
                            className={btnGhost}
                          >
                            {tr('Remove')}
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-brand-grey">{MENU_IMAGE_FORMATS_HINT}</p>
                      {imageError && <p className="text-xs font-bold text-red-600">{imageError}</p>}
                    </div>
                  </div>
                </Field>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-sm font-bold text-brand-dark pb-3">
                  <input type="checkbox" checked={itemForm.is_available} onChange={(e) => setItemForm((f) => ({ ...f, is_available: e.target.checked }))} />
                  {tr('Available to customers')}
                </label>
              </div>
              <div className="md:col-span-2">
                <Field label={tr('Description')}>
                  <textarea className={`${inputClass} min-h-20 resize-y`} value={itemForm.description} onChange={(e) => setItemForm((f) => ({ ...f, description: e.target.value }))} />
                </Field>
              </div>
              <div className="md:col-span-2 flex gap-2">
                <button type="submit" disabled={saving || !itemForm.name.trim() || !itemForm.price} className={btnPrimary}>
                  {editingItemId ? tr('Save changes') : tr('Add item')}
                </button>
                <button type="button" className={btnGhost} onClick={cancelForm}>{tr('Cancel')}</button>
              </div>
            </form>
          </div>
        )}

        {items.length > 0 && <CategoryFilter options={categoryOptions} selected={selectedCategory} onChange={setSelectedCategory} total={items.length} visible={visibleItems.length} />}

        {items.length === 0 ? (
          <EmptyState icon={UtensilsCrossed} title={tr('No menu items yet')} message={tr('Add your first dish so customers can start ordering.')} />
        ) : visibleItems.length === 0 ? (
          <p className="py-8 text-center text-sm text-brand-grey">{tr('No menu items in this category.')}</p>
        ) : (
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="rp-items w-full text-start">
              <thead>
                <tr className="border-b border-brand-border text-[11px] font-bold uppercase tracking-wider text-brand-grey">
                  <th className="py-3 pe-4">{tr('Item')}</th>
                  <th className="py-3 pe-4">{tr('Category')}</th>
                  <th className="py-3 pe-4">{tr('Price')}</th>
                  <th className="py-3 pe-4">{tr('Status')}</th>
                  <th className="py-3 text-end">{tr('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item) => {
                  const category = categories.find((c) => c.id === item.category_id);
                  return (
                    <tr key={item.id} className="border-b border-brand-border/70 last:border-0 hover:bg-brand-surface/60">
                      <td className="py-4 pe-4">
                        <div className="flex items-center gap-3">
                        {item.image_url && <img src={item.image_url} alt={item.name} loading="lazy" className="h-14 w-14 shrink-0 rounded-lg object-contain border border-brand-border" />}
                        <div>
                        <div className="font-bold text-brand-black">{item.name}</div>
                        {item.description && <div className="text-xs text-brand-grey mt-0.5 line-clamp-1">{item.description}</div>}
                        </div>
                        </div>
                      </td>
                      <td className="py-4 pe-4 text-sm text-brand-grey">{category?.name || '—'}</td>
                      <td className="py-4 pe-4 text-sm font-bold text-brand-dark tabular-nums">
                        {fmtSAR(item.price)}
                        {item.size_options?.filter(size => size.enabled !== false).map(size => <div key={size.id} className="text-xs font-normal">{size.label}: {fmtSAR(size.price)}</div>)}
                      </td>
                      <td className="py-4 pe-4">
                        <Badge tone={item.is_available ? 'green' : 'grey'}>{item.is_available ? tr('Available') : tr('Hidden')}</Badge>
                      </td>
                      <td className="py-4">
                        <div className="flex items-center justify-end gap-2">
                          <IconAction label={tr('Edit')} onClick={() => { setImageError(null); editItem(item); setShowForm(true); }}>
                            <Edit3 className="w-4 h-4" />
                          </IconAction>
                          <IconAction label={tr('Delete')} danger onClick={() => removeItem(item.id)}>
                            <Trash2 className="w-4 h-4" />
                          </IconAction>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function CategoriesTab({
  categories,
  categoryForm,
  setCategoryForm,
  editingCategoryId,
  setEditingCategoryId,
  saving,
  saveCategory,
  editCategory,
  removeCategory,
}) {
  return (
    <div className="space-y-5">
      <Panel className="p-5 md:p-6">
        <SectionHeader
          title={editingCategoryId ? tr('Edit category') : tr('Add category')}
          subtitle={tr('Group menu items into sections like Meals, Drinks, or Combos')}
        />
        <form onSubmit={saveCategory} className="grid grid-cols-1 md:grid-cols-[1.4fr_0.6fr_auto_auto] gap-3 items-end">
          <Field label={tr('Category name *')}>
            <input className={inputClass} value={categoryForm.name} onChange={(e) => setCategoryForm((f) => ({ ...f, name: e.target.value }))} required placeholder={tr('e.g. Meals')} />
          </Field>
          <Field label={tr('Sort order')}>
            <input type="number" className={inputClass} value={categoryForm.sort_order} onChange={(e) => setCategoryForm((f) => ({ ...f, sort_order: e.target.value }))} />
          </Field>
          <label className="flex items-center gap-2 text-sm font-bold text-brand-dark h-[46px] px-1">
            <input type="checkbox" checked={categoryForm.is_active} onChange={(e) => setCategoryForm((f) => ({ ...f, is_active: e.target.checked }))} />
            {tr('Active')}
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={saving || !categoryForm.name.trim()} className={btnPrimary + ' !whitespace-nowrap'}>
              {editingCategoryId ? tr('Save') : tr('Add')}
            </button>
            {editingCategoryId && (
              <button
                type="button"
                className={btnGhost}
                onClick={() => {
                  setEditingCategoryId(null);
                  setCategoryForm(emptyCategory);
                }}
              >
                {tr('Cancel')}
              </button>
            )}
          </div>
        </form>
      </Panel>

      <Panel className="p-5 md:p-6">
        <SectionHeader title={tr('All categories ({length})', { length: categories.length })} subtitle={tr('Lower sort numbers appear first')} />
        {categories.length === 0 ? (
          <EmptyState icon={LayoutList} title={tr('No categories yet')} message={tr('Create your first category to organize the menu.')} />
        ) : (
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="rp-categories w-full text-start">
              <thead>
                <tr className="border-b border-brand-border text-[11px] font-bold uppercase tracking-wider text-brand-grey">
                  <th className="py-3 pe-4">{tr('Name')}</th>
                  <th className="py-3 pe-4">{tr('Sort')}</th>
                  <th className="py-3 pe-4">{tr('Status')}</th>
                  <th className="py-3 text-end">{tr('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.id} className="border-b border-brand-border/70 last:border-0 hover:bg-brand-surface/60">
                    <td className="py-4 pe-4 font-bold text-brand-black">{category.name}</td>
                    <td className="py-4 pe-4 text-sm text-brand-grey tabular-nums">{category.sort_order}</td>
                    <td className="py-4 pe-4">
                      <Badge tone={category.is_active ? 'green' : 'grey'}>{category.is_active ? tr('Active') : tr('Hidden')}</Badge>
                    </td>
                    <td className="py-4">
                      <div className="flex items-center justify-end gap-2">
                        <IconAction label={tr('Edit')} onClick={() => editCategory(category)}>
                          <Edit3 className="w-4 h-4" />
                        </IconAction>
                        <IconAction label={tr('Delete')} danger onClick={() => removeCategory(category.id)}>
                          <Trash2 className="w-4 h-4" />
                        </IconAction>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function BusinessTab({ merchant, businessForm, setBusinessForm, setMerchant, saving, saveBusiness }) {
  const logoInputRef = useRef(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState(null);

  async function handleLogoFile(file) {
    if (!file) return;
    setLogoError(null);

    const check = validateLogoFile(file);
    if (!check.ok) {
      setLogoError(check.error);
      return;
    }

    setUploadingLogo(true);
    try {
      const signed = await api.merchantLogoSignedUrl({
        file_name: file.name,
        mime_type: check.mimeType,
      });
      if (file.size > signed.maxBytes) {
        throw new Error(tr('Logo must be 2 MB or smaller.'));
      }
      await uploadProofFile(signed.bucket, signed.path, signed.token, file);
      const data = await api.merchantLogoConfirm({
        path: signed.path,
        size_bytes: file.size,
      });
      setMerchant(data.merchant);
      setBusinessForm(toBusinessForm(data.merchant));
      notifySuccess(tr('Logo updated'));
    } catch (err) {
      setLogoError(err.message);
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleRemoveLogo() {
    const confirmed = await confirmAction({
      title: tr('Remove logo?'),
      text: tr('Your business will show a placeholder until you upload a new logo.'),
      confirmText: tr('Remove logo'),
      danger: true,
    });
    if (!confirmed) return;

    setUploadingLogo(true);
    setLogoError(null);
    try {
      const data = await api.merchantUpdateProfile(
        businessPayload({ ...businessForm, logo_url: '' })
      );
      setMerchant(data.merchant);
      setBusinessForm(toBusinessForm(data.merchant));
      notifySuccess(tr('Logo removed'));
    } catch (err) {
      setLogoError(err.message);
    } finally {
      setUploadingLogo(false);
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)] gap-5 items-start">
      <Panel className="p-5 md:p-6">
        <SectionHeader title={tr('Business information')} subtitle={tr('Details shown to customers and used for delivery')} />
        <form onSubmit={saveBusiness} className="space-y-6">
          <div className="space-y-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-grey">{tr('Basics')}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Field label={tr('Business name *')}>
                  <input className={inputClass} value={businessForm.name} onChange={(e) => setBusinessForm((f) => ({ ...f, name: e.target.value }))} required />
                </Field>
              </div>
              <Field label={tr('Cuisine type')}>
                <input className={inputClass} value={businessForm.cuisine_type} onChange={(e) => setBusinessForm((f) => ({ ...f, cuisine_type: e.target.value }))} placeholder={tr('Filipino BBQ')} />
              </Field>
              <div className="md:col-span-2">
                <Field label={tr('Business logo')}>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="w-20 h-20 rounded-2xl border border-brand-border bg-brand-surface flex items-center justify-center overflow-hidden shrink-0">
                      {businessForm.logo_url ? (
                        <img src={businessForm.logo_url} alt="" className="w-full h-full object-contain" />
                      ) : (
                        <Store className="w-8 h-8 text-brand-orange/50" />
                      )}
                    </div>
                    <div className="space-y-2 min-w-0">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept={LOGO_ACCEPT}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          handleLogoFile(file);
                        }}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          disabled={uploadingLogo || saving}
                          className={`${btnPrimary} !py-2 !px-4 text-sm inline-flex items-center gap-2`}
                        >
                          {uploadingLogo ? (
                            <Spinner className="!border-white/40 !border-t-white" />
                          ) : (
                            <>
                              <UploadCloud className="w-4 h-4" />
                              {businessForm.logo_url ? tr('Replace logo') : tr('Upload logo')}
                            </>
                          )}
                        </button>
                        {businessForm.logo_url && (
                          <button
                            type="button"
                            onClick={handleRemoveLogo}
                            disabled={uploadingLogo || saving}
                            className={btnGhost}
                          >
                            {tr('Remove')}
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-brand-grey">{LOGO_FORMATS_HINT}</p>
                      {logoError && <p className="text-xs font-bold text-red-600">{logoError}</p>}
                    </div>
                  </div>
                </Field>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-grey">{tr('Location')}</p>
            <LocationPicker
              label={tr('Restaurant location (pickup point for drivers)')}
              placeholder={tr('Search your street, district, or business name')}
              address={businessForm.address}
              coords={
                businessForm.lat !== '' && businessForm.lat != null &&
                businessForm.lng !== '' && businessForm.lng != null
                  ? { lat: Number(businessForm.lat), lng: Number(businessForm.lng) }
                  : null
              }
              street={businessForm.street}
              buildingNumber={businessForm.building_number}
              onChange={({ address: nextAddress, coords: nextCoords, street: nextStreet, buildingNumber: nextBuilding }) =>
                setBusinessForm((f) => ({
                  ...f,
                  address: nextAddress,
                  street: nextStreet || '',
                  building_number: nextBuilding || '',
                  lat: nextCoords?.lat ?? '',
                  lng: nextCoords?.lng ?? '',
                }))
              }
            />
            <p className="text-xs text-brand-grey">
              {tr('The pin sets your 15 km delivery radius and where drivers go to pick up. Required to stay listed.')}
            </p>
          </div>

          <div className="space-y-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-grey">{tr('About')}</p>
            <Field label={tr('Description')}>
              <textarea className={`${inputClass} min-h-28 resize-y`} value={businessForm.description} onChange={(e) => setBusinessForm((f) => ({ ...f, description: e.target.value }))} />
            </Field>
          </div>

          <button type="submit" disabled={saving || !businessForm.name.trim()} className={btnPrimary}>
            {tr('Save business info')}
          </button>
        </form>
      </Panel>

      <Panel className="p-5 md:p-6 xl:sticky xl:top-[96px]">
        <SectionHeader title={tr('Live preview')} subtitle={tr('How your listing appears internally')} />
        <div className="rounded-2xl border border-brand-border overflow-hidden">
          <div className="h-28 bg-gradient-to-br from-brand-orange/20 via-brand-orange/5 to-brand-surface flex items-center justify-center">
            {businessForm.logo_url ? (
              <img src={businessForm.logo_url} alt="" className="w-16 h-16 object-contain" />
            ) : (
              <ImageIcon className="w-10 h-10 text-brand-orange/60" />
            )}
          </div>
          <div className="p-4 space-y-3">
            <div>
              <div className="font-black text-brand-black text-lg">{businessForm.name || tr('Business name')}</div>
              <div className="text-sm text-brand-grey">{businessForm.cuisine_type || tr('Cuisine type')}</div>
            </div>
            {businessForm.address && (
              <p className="text-xs text-brand-grey flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                {businessForm.address}
              </p>
            )}
            {businessForm.description && (
              <p className="text-sm text-brand-dark leading-relaxed line-clamp-4">{businessForm.description}</p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge tone={merchant?.isActive ? 'green' : 'amber'}>
                {merchant?.isActive ? tr('Listed') : tr('Pending listing')}
              </Badge>
              <Badge tone={merchant?.status === 'active' ? 'green' : 'red'}>{merchant?.status || tr('active')}</Badge>
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}

export default function MerchantDashboard() {
  const [params, setParams] = useSearchParams();
  const activeTab = MERCHANT_NAV.find(page => page.id === params.get('tab'))?.id ?? 'overview';
  function navigate(id) {
    if (activeTab === id) return;
    const next = new URLSearchParams(params);
    if (id === 'overview') next.delete('tab');
    else next.set('tab', id);
    setParams(next);
    window.scrollTo(0, 0);
  }
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [merchant, setMerchant] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsError, setAnalyticsError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [businessForm, setBusinessForm] = useState(emptyBusiness);
  const [categoryForm, setCategoryForm] = useState(emptyCategory);
  const [itemForm, setItemForm] = useState(emptyItem);
  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [editingItemId, setEditingItemId] = useState(null);
  const [showItemForm, setShowItemForm] = useState(false);
  const [error, setError] = useState(null);
  // Bumped on every order event so the Orders tab refetches. The SUBSCRIPTION
  // has to live here rather than in MerchantOrders: that component is mounted
  // only while the Orders tab is open, and this dashboard opens on Overview,
  // so a restaurant sitting on the default screen heard nothing at all.
  const [orderPing, setOrderPing] = useState(0);

  useEffect(() => {
    if (activeTab !== 'overview' || !merchant?.id) return;
    let current = true;
    api.merchantAnalytics().then(data => { if (current) { setAnalytics(data); setAnalyticsError(null); } })
      .catch(err => { if (current) setAnalyticsError(err.message); });
    return () => { current = false; };
  }, [activeTab, merchant?.id, orderPing]);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.is_active !== false),
    [categories]
  );

  // `silent` skips the full-page spinner. Callers that pass an event object
  // (onSaved={load} and friends) destructure to the default, which is the
  // loud behaviour they already had.
  async function load({ silent = false } = {}) {
    setError(null);
    if (!silent) setLoading(true);
    try {
      const menuData = await api.merchantMenu();
      setMerchant(menuData.merchant);
      setCategories(menuData.categories || []);
      setItems(menuData.items || []);
      if (!silent) setBusinessForm(toBusinessForm(menuData.merchant));
      if (silent) setOrderPing(n => n + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const id = window.setTimeout(() => load(), 0);
    return () => window.clearTimeout(id);
  }, []);

  const connected = useBroadcast(
    `merchant-${merchant?.id}`,
    {
      // Sound FIRST, then refresh: the alert is the point of this handler on a
      // busy counter and must not wait on a network round trip. This one keeps
      // ringing until somebody acknowledges it — a single burst was missable
      // and the server-side chase is ten minutes behind.
      new_order: (payload) => {
        startUrgentAlert(payload?.orderCode);
        setOrderPing((n) => n + 1);
      },
      // The "you still have not started this" chase. One burst is right here:
      // the order is already accepted, so nobody is waiting on a first tap.
      preparing_overdue: () => {
        playAlert('order');
        setOrderPing((n) => n + 1);
      },
      // Acknowledge HERE, not only in the orders tab. The tab is mounted just
      // when it is open and the dashboard opens on Overview, so an admin
      // accepting on the merchant's behalf left the chime repeating for two
      // minutes over work already done. Every order_update emit carries
      // orderCode, and any order_update means it is no longer waiting on us.
      order_update: (payload) => {
        acknowledgeUrgentAlert(payload?.orderCode);
        setOrderPing((n) => n + 1);
      },
      payment_update: () => setOrderPing((n) => n + 1),
      // Admin suspended/reactivated the restaurant, or moved its credit limit
      // (adminFoodController emits this on all three). Nothing listened for it
      // before and useBroadcast silently drops events with no handler, so a
      // suspended merchant kept taking orders they could no longer fulfil
      // until someone happened to reload. Refetch the merchant record itself,
      // not just the order list.
      // Silent: the loud path swaps the whole page for a spinner, which
      // unmounts NewOrderAlertBar mid-alarm -- the Silence and View orders
      // buttons vanish while the chime keeps going.
      merchant_update: () => load({ silent: true }),
    },
    realtimeEnabled && !!merchant?.id
  );

  // Realtime is an ACCELERATOR here, not the transport. useBroadcast returns
  // `connected` precisely so callers can fall back, and the customer tracking
  // pages already do -- but these dashboards discarded it, so a merchant whose
  // socket dropped (tablet asleep, Wi-Fi roam, captive portal, Realtime
  // degraded) stopped receiving orders with a screen that still looked
  // perfectly healthy. Silence is indistinguishable from "no orders", and the
  // alarm only rings on events that arrive.
  useEffect(() => {
    if (connected) return undefined;
    const t = setInterval(() => setOrderPing((n) => n + 1), 15000);
    return () => clearInterval(t);
  }, [connected]);


  async function saveBusiness(e) {
    e.preventDefault();
    if (
      businessForm.lat === '' || businessForm.lat == null ||
      businessForm.lng === '' || businessForm.lng == null
    ) {
      setError(tr('Pin your restaurant location on the map (search or use current location) so drivers know where to pick up.'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const data = await api.merchantUpdateProfile(businessPayload(businessForm));
      setMerchant(data.merchant);
      setBusinessForm(toBusinessForm(data.merchant));
      setAnalytics(await api.merchantAnalytics());
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function saveCategory(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: categoryForm.name.trim(),
        sort_order: Number(categoryForm.sort_order || 0),
        is_active: !!categoryForm.is_active,
      };
      if (editingCategoryId) await api.merchantUpdateCategory(editingCategoryId, payload);
      else await api.merchantAddCategory(payload);
      setCategoryForm(emptyCategory);
      setEditingCategoryId(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function saveItem(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingItemId) await api.merchantUpdateItem(editingItemId, itemPayload(itemForm));
      else await api.merchantAddItem(itemPayload(itemForm));
      setItemForm(emptyItem);
      setEditingItemId(null);
      await load();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function removeCategory(id) {
    const confirmed = await confirmAction({
      title: tr('Delete category?'),
      text: tr('Items in it will stay on the menu without a category.'),
      confirmText: tr('Delete category'),
      danger: true,
    });
    if (!confirmed) return;
    await api.merchantDeleteCategory(id);
    await load();
    notifySuccess(tr('Category deleted'));
  }

  async function removeItem(id) {
    const confirmed = await confirmAction({
      title: tr('Delete menu item?'),
      text: tr('This item will be removed from your menu permanently.'),
      confirmText: tr('Delete item'),
      danger: true,
    });
    if (!confirmed) return;
    await api.merchantDeleteItem(id);
    await load();
    notifySuccess(tr('Menu item deleted'));
  }

  function editCategory(category) {
    setEditingCategoryId(category.id);
    setCategoryForm({
      name: category.name || '',
      sort_order: category.sort_order ?? 0,
      is_active: category.is_active !== false,
    });
  }

  function editItem(item) {
    setEditingItemId(item.id);
    setItemForm({
      category_id: item.category_id || '',
      name: item.name || '',
      description: item.description || '',
      price: item.price ?? '',
      item_type: item.item_type || 'meal_package',
      image_url: item.image_url || '',
      is_available: item.is_available !== false,
    });
  }

  return (
    <ControlLayout pages={MERCHANT_NAV} groups={restaurantGroups} portal="Restaurant"
      brand="Restaurant portal" profileLabel="Restaurant owner" activeTab={activeTab}
      onTabChange={navigate}>
      {loading ? (
        <div className="flex justify-center py-24">
          <Spinner className="!w-8 !h-8" />
        </div>
      ) : (
        <div className="space-y-5 w-full">
          <NewOrderAlertBar onOpenOrders={() => navigate('orders')} />

      {!connected && (
            <div
              role="status"
              className="rp-sync"
            >
              {tr('Live updates offline. Checking orders every 15 seconds.')}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-bold">
              {error} <button className="underline" onClick={() => load()}>{tr('Retry')}</button>
            </div>
          )}

          {activeTab === 'overview' && analyticsError && (
            <p role="alert" className="text-brand-red">{tr('Could not refresh order totals.')}{' '}
              <button className="underline" onClick={() => setOrderPing(n => n + 1)}>{tr('Retry')}</button>
            </p>
          )}
          {activeTab === 'overview' && (
            <OverviewTab navigate={navigate} merchant={merchant} analytics={analytics} categories={categories} items={items} />
          )}

          {activeTab === 'orders' && <MerchantOrders merchant={merchant} ping={orderPing} />}

          {activeTab === 'business' && (
            <div className="space-y-4">
              <BusinessTab
                merchant={merchant}
                businessForm={businessForm}
                setBusinessForm={setBusinessForm}
                setMerchant={setMerchant}
                saving={saving}
                saveBusiness={saveBusiness}
              />
              {/* Separate from the profile form on purpose: these write
                  through their own endpoints, not the profile PATCH whose
                  whitelist stops a merchant listing itself. */}
              <StoreHoursEditor
                load={api.merchantHours}
                save={(hours) => api.merchantSetHours(hours)}
                setAccepting={(accepting) => api.merchantSetAccepting(accepting)}
              />
            </div>
          )}

          {activeTab === 'categories' && (
            <CategoriesTab
              categories={categories}
              categoryForm={categoryForm}
              setCategoryForm={setCategoryForm}
              editingCategoryId={editingCategoryId}
              setEditingCategoryId={setEditingCategoryId}
              saving={saving}
              saveCategory={saveCategory}
              editCategory={editCategory}
              removeCategory={removeCategory}
            />
          )}

          {activeTab === 'menu' && <CatalogReview />}
          {activeTab === 'menu' && (
            <MenuTab
              items={items}
              categories={categories}
              activeCategories={activeCategories}
              itemForm={itemForm}
              setItemForm={setItemForm}
              editingItemId={editingItemId}
              setEditingItemId={setEditingItemId}
              showForm={showItemForm}
              setShowForm={setShowItemForm}
              saving={saving}
              saveItem={saveItem}
              editItem={editItem}
              removeItem={removeItem}
            />
          )}
        </div>
      )}
    </ControlLayout>
  );
}
