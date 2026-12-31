import { SheetHandle, confirmAddition } from '../components/OrderMotion';
import { ScreenSkeleton, useLoadingGate } from '../components/Loading';
// ---------------------------------------------------------------------
// Ecommerce — store catalogue: /shop/s/:id
// Category tabs, product cards, a variant picker sheet for products with
// options.
//
// Stock is shown as a BAND ('In stock' / 'Only a few left' / 'Out of
// stock'), never a number: the API withholds exact counts because polling
// them over time would reveal the store's sales velocity per SKU.
// ---------------------------------------------------------------------
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ShoppingBag, Plus, ShoppingCart, ArrowLeft } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/AuthProvider';
import { fmtSAR, availabilityMeta, TONE_CLASSES, liveProductImage } from '../lib/constants';
import { PortalShell, Card, Spinner, btnPrimary, btnGhost } from '../components/ui';
import { aboveBottomNav } from '../lib/platformView';
import OpeningHoursCard, { ClosedBanner } from '../components/OpeningHours';
import { tr } from '../../lib/i18n.js';

function AvailabilityPill({ band }) {
  if (band === 'in_stock') return null; // the common case needs no shouting
  const meta = availabilityMeta(band);
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border ${TONE_CLASSES[meta.tone]}`}
    >
      {meta.label}
    </span>
  );
}

function ProductCard({ product, onAdd, busy, closed = false }) {
  // Closed is a store-level state, sold out is a product one — both disable
  // the button, and the backend rejects either way if a client tries anyway.
  const soldOut = product.availability === 'out' || !product.isAvailable || closed;
  const hasVariants = (product.variants || []).length > 0;
  // With variants the card shows the cheapest option as a "from" price.
  const displayPrice = hasVariants
    ? Math.min(...product.variants.map((v) => v.price))
    : product.price;

  return (
    <div
      className={`flex gap-3 p-3 bg-white border border-brand-border rounded-2xl ${
        soldOut ? 'opacity-60' : ''
      }`}
    >
      <div className="w-20 h-20 shrink-0 rounded-xl bg-brand-surface overflow-hidden flex items-center justify-center">
        {liveProductImage(product.imageUrl) ? (
          <img src={liveProductImage(product.imageUrl)} alt={product.name} className="w-full h-full object-cover" />
        ) : (
          <ShoppingBag className="w-6 h-6 text-brand-grey/40" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p dir="auto" className="font-bold text-brand-black leading-tight truncate">{product.name}</p>
            {(product.brand || product.unit) && (
              <p className="text-xs text-brand-grey mt-0.5">
                {[product.brand, product.unit].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
          <AvailabilityPill band={soldOut ? 'out' : product.availability} />
        </div>

        {product.description && (
          <p className="text-xs text-brand-grey mt-1 line-clamp-2">{product.description}</p>
        )}

        <div className="flex items-center justify-between mt-2">
          <p className="font-black text-brand-orange">
            {hasVariants && <span className="text-xs font-bold text-brand-grey me-1">{tr('from')}</span>}
            {fmtSAR(displayPrice)}
          </p>
          <button
            onClick={event => onAdd(product, event.currentTarget.getBoundingClientRect())}
            disabled={soldOut || busy}
            className={btnPrimary + ' !py-1.5 !px-3 text-sm disabled:opacity-50'}
          >
            {busy ? <Spinner className="!border-white/40 !border-t-white !w-4 !h-4" /> : <Plus className="w-4 h-4" />}
            {hasVariants ? tr('Options') : tr('Add')}
          </button>
        </div>
      </div>
    </div>
  );
}

// Bottom sheet for products with variants. Mirrors the food SizePickerSheet
// shape so the two storefronts feel identical.
function VariantPickerSheet({ product, onClose, onConfirm, busy }) {
  const options = (product?.variants || []).filter((v) => v.availability !== 'out');
  const [selected, setSelected] = useState(options[0]?.id || null);

  useEffect(() => {
    setSelected(options[0]?.id || null);
  }, [product]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!product) return null;
  const chosen = options.find((o) => o.id === selected);

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 bg-black/40 z-40"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.div
        className="fixed left-0 right-0 bottom-0 z-50 bg-white rounded-t-3xl p-5 max-h-[80vh] overflow-y-auto"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
      >
        <SheetHandle onClose={onClose} />
        <p className="font-black text-brand-black">{product.name}</p>
        <p className="text-sm text-brand-grey mb-4">{tr('Choose an option')}</p>

        <div className="space-y-2">
          {options.map((o) => (
            <button
              key={o.id}
              onClick={() => setSelected(o.id)}
              className={`w-full flex items-center justify-between p-3 rounded-xl border text-start transition-colors ${
                selected === o.id
                  ? 'border-brand-orange bg-brand-warm'
                  : 'border-brand-border bg-white'
              }`}
            >
              <span className="min-w-0">
                <span className="font-bold text-brand-black block truncate">{o.label}</span>
                {o.sku && <span className="text-xs text-brand-grey font-mono">{o.sku}</span>}
              </span>
              <span className="flex items-center gap-2 shrink-0">
                <AvailabilityPill band={o.availability} />
                <span className="font-black text-brand-orange">{fmtSAR(o.price)}</span>
              </span>
            </button>
          ))}
          {options.length === 0 && (
            <p className="text-sm text-brand-grey text-center py-6">
              {tr('Every option is out of stock right now.')}
            </p>
          )}
        </div>

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className={btnGhost + ' flex-1'}>
            {tr('Cancel')}
          </button>
          <button
            onClick={event => onConfirm(chosen, event.currentTarget.getBoundingClientRect())}
            disabled={!chosen || busy}
            className={btnPrimary + ' flex-1 disabled:opacity-50'}
          >
            {busy ? <Spinner className="!border-white/40 !border-t-white" /> : tr('Add {s}', { s: chosen ? fmtSAR(chosen.price) : '' })}
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

export default function StorePage() {
  const { id } = useParams();
  const { session } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const waiting = useLoadingGate(loading && !error) && !error;
  const [activeCat, setActiveCat] = useState('all');
  const [cart, setCart] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [sheetProduct, setSheetProduct] = useState(null);

  useEffect(() => {
    setLoading(true);
    api
      .shopStore(id)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!session) return;
    api.shopCart(id).then(setCart).catch(() => {});
  }, [id, session]);

  const itemCount = (cart?.items || []).reduce((n, i) => n + i.quantity, 0);

  const visible = useMemo(() => {
    const products = data?.products || [];
    if (activeCat !== 'all') return products.filter(p => p.categoryId === activeCat);
    return products;
  }, [data, activeCat]);

  function handleAdd(product, origin) {
    if (!session) {
      // Bounce through login and come straight back to this store.
      navigate(`/login?next=${encodeURIComponent(`/shop/s/${id}`)}`);
      return;
    }
    if ((product.variants || []).length > 0) {
      setSheetProduct(product);
      return;
    }
    addToCart(product, null, origin);
  }

  async function addToCart(product, variant, origin) {
    setBusyId(product.id);
    try {
      setCart(await api.shopCartAdd({
        product_id: product.id,
        quantity: 1,
        ...(variant ? { variant_id: variant.id } : {}),
      }));
      confirmAddition(origin, liveProductImage(product.imageUrl));
      setSheetProduct(null);
    } catch {
      /* api.js already surfaced the message */
    } finally {
      setBusyId(null);
    }
  }

  if (waiting || loading) {
    return (
      <PortalShell title={tr('Shop')}>
        <ScreenSkeleton kind="menu" />
      </PortalShell>
    );
  }

  if (error) {
    return (
      <PortalShell title={tr('Shop')} onBack={() => navigate('/shop')}>
        <Card className="p-8 text-center">
          <p className="font-bold text-brand-black">{error}</p>
          <Link to="/shop" className={btnPrimary + ' mt-4 inline-flex'}>
            <ArrowLeft className="w-4 h-4" /> {tr('Back to stores')}
          </Link>
        </Card>
      </PortalShell>
    );
  }

  const store = data.store;

  return (
    <PortalShell title={tr('Shop')} onBack={() => navigate('/shop')} wide>
      <h1 className="text-2xl font-black tracking-tight wrap-anywhere">{store.name}</h1>
      {store.cuisine_type && <p className="text-sm text-brand-grey">{store.cuisine_type}</p>}
      {store.address && <p className="text-sm text-brand-grey mb-4">{store.address}</p>}

      {store.previewOnly ? (
        <Card className="p-4 mb-4 border-amber-300 bg-amber-50">
          <p className="font-bold text-brand-dark text-sm">{tr('Catalog preview')}</p>
          <p className="text-xs text-brand-grey mt-0.5">{tr('Browse this shop\'s products. Ordering is unavailable until prices and the pickup location are confirmed.')}</p>
        </Card>
      ) : (
        <><ClosedBanner merchant={store} noun="store" /><OpeningHoursCard merchant={store} /></>
      )}

      <div className="flex gap-2 overflow-x-auto pb-3 mb-4 -mx-1 px-1 md:sticky md:top-0 bg-brand-muted/80 backdrop-blur z-10">
        <button
          onClick={() => setActiveCat('all')}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-sm font-bold border ${
            activeCat === 'all'
              ? 'bg-brand-orange text-white border-brand-orange'
              : 'bg-white text-brand-grey border-brand-border'
          }`}
        >
          {tr('All')}
        </button>
        {(data.categories || []).map((c) => (
          <button
            key={c.id}
            onClick={() => setActiveCat(c.id)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-sm font-bold border ${
              activeCat === c.id
                ? 'bg-brand-orange text-white border-brand-orange'
                : 'bg-white text-brand-grey border-brand-border'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {visible.length === 0 && !(activeCat === 'all' && data.productPreviews?.length > 0) ? (
        <Card className="p-8 text-center">
          <p className="font-bold text-brand-black">{tr('Nothing here yet')}</p>
          <p className="text-sm text-brand-grey mt-1">{tr('This store has no products in that category.')}</p>
        </Card>
      ) : (
        <div className="listing-grid grid gap-4 sm:grid-cols-2 xl:grid-cols-3 pb-6">
          {visible.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onAdd={handleAdd}
              busy={busyId === p.id}
              closed={store.isOpen === false}
            />
          ))}
        </div>
      )}

      {activeCat === 'all' && data.productPreviews?.length > 0 && (
        <section className="mt-8 pb-6" aria-label={tr('Products awaiting prices')}>
          <h2 className="text-lg font-bold text-brand-black mb-2">{tr('Products awaiting prices')}</h2>
          <p className="text-sm text-brand-grey mb-4">{tr('These products are shown for preview. Ordering opens after their prices are confirmed.')}</p>
          <div className="listing-grid grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.productPreviews.map((item) => (
              <div key={item.id} className="flex gap-3 rounded-xl border border-brand-border bg-white p-3">
                {item.imageUrl && <img src={item.imageUrl} alt={item.name} className="h-24 w-24 shrink-0 rounded-lg object-contain" />}
                <div><p className="font-bold text-brand-black">{item.name}</p>
                  <p className="text-xs text-brand-grey">{item.category}</p>
                  <p className="text-sm font-semibold text-amber-800 mt-2">{tr('Price pending · Unavailable to order')}</p></div>
              </div>
            ))}
          </div>
        </section>
      )}

      {itemCount > 0 && (
        <div className={`${aboveBottomNav()} fixed left-0 right-0 p-4 bg-white border-t border-brand-border z-20`}>
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-brand-grey">
                {tr('{itemCount} item{s}', { itemCount, s: itemCount === 1 ? '' : 's' })}
              </p>
              <p className="font-black text-brand-black">{fmtSAR(cart?.subtotal || 0)}</p>
            </div>
            <Link to={`/shop/cart?s=${id}`} className={btnPrimary}>
              <ShoppingCart className="w-4 h-4" /> {tr('View cart')}
            </Link>
          </div>
        </div>
      )}

      {sheetProduct && (
        <VariantPickerSheet
          product={sheetProduct}
          onClose={() => setSheetProduct(null)}
          onConfirm={(variant, origin) => addToCart(sheetProduct, variant, origin)}
          busy={busyId === sheetProduct.id}
        />
      )}
    </PortalShell>
  );
}
