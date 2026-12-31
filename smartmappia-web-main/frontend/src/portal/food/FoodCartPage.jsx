import MinimumProgress from '../components/MinimumProgress';
import { ScreenSkeleton, useLoadingGate } from '../components/Loading';
// ---------------------------------------------------------------------
// Food Delivery — cart: /food/cart?m=<merchantId>
// Quantity steppers + totals, and THE 30 SAR minimum gate: below the
// minimum the checkout button is disabled and an inline message shows
// exactly how much more to add. (The backend re-enforces this at
// checkout — this is the friendly first line.)
// ---------------------------------------------------------------------
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingCart, AlertCircle, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { fmtSAR, vatLabel } from '../lib/constants';
import { PortalShell, Card, Badge, Spinner, btnPrimary, btnGhost } from '../components/ui';
import { aboveBottomNav } from '../lib/platformView';
import { tr } from '../../lib/i18n.js';

const MAX_QTY = 50;

// Editable quantity: +/- steppers AND a manually typeable number. Typing is
// debounced so each keystroke doesn't fire a PATCH; blur/Enter commits
// immediately. Empty or 0 falls back to the server value (delete via trash).
function QtyControl({ line, busy, onChange }) {
  const [text, setText] = useState(String(line.quantity));
  const timer = useRef(null);

  // Server value changed (another stepper press, refresh) -> resync the input.
  useEffect(() => { setText(String(line.quantity)); }, [line.quantity]);

  function commit(raw) {
    const n = Math.min(Math.max(parseInt(raw, 10) || 0, 0), MAX_QTY);
    if (!n) { setText(String(line.quantity)); return; }
    if (n !== line.quantity) onChange(line, n);
    setText(String(n));
  }

  function handleType(value) {
    if (!/^\d{0,2}$/.test(value)) return;
    setText(value);
    clearTimeout(timer.current);
    if (value !== '') timer.current = setTimeout(() => commit(value), 700);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={() => { clearTimeout(timer.current); onChange(line, line.quantity - 1); }}
        className="w-8 h-8 rounded-lg border border-brand-border flex items-center justify-center text-brand-dark hover:bg-brand-surface cursor-pointer disabled:opacity-50"
        title={tr('Decrease')}
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      {busy ? (
        <span className="w-11 flex justify-center"><Spinner className="!w-4 !h-4" /></span>
      ) : (
        <input
          type="text"
          inputMode="numeric"
          value={text}
          onChange={(e) => handleType(e.target.value)}
          onBlur={() => { clearTimeout(timer.current); commit(text); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { clearTimeout(timer.current); commit(text); e.target.blur(); } }}
          className="w-11 h-8 text-center font-extrabold text-brand-dark tabular-nums rounded-lg border border-brand-border focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/20 outline-none"
          aria-label={tr('Quantity')}
        />
      )}
      <button
        type="button"
        disabled={busy || !line.isAvailable || line.quantity >= MAX_QTY}
        onClick={() => { clearTimeout(timer.current); onChange(line, line.quantity + 1); }}
        className="w-8 h-8 rounded-lg border border-brand-border flex items-center justify-center text-brand-dark hover:bg-brand-surface cursor-pointer disabled:opacity-50"
        title={tr('Increase')}
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export default function FoodCartPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  function goBack() {
    if (state?.fromCartMenu) navigate(-1);
    else navigate('/home', { replace: true });
  }
  const [params] = useSearchParams();
  const merchantId = params.get('m');
  const [cart, setCart] = useState(null);
  const [error, setError] = useState(null);
  const waiting = useLoadingGate(!cart && !error) && !error;
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (!merchantId) return;
    let active = true;
    setError(null);
    setCart(null);
    api.foodCart(merchantId).catch(() => null).then(data => {
      if (active) setCart(data ?? { items: [] });
    });
    return () => { active = false; };
  }, [merchantId]);

  async function changeQty(line, quantity) {
    setBusyId(line.id);
    setError(null);
    try {
      setCart(await api.foodCartUpdate(line.id, quantity));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function removeLine(line) {
    setBusyId(line.id);
    setError(null);
    try {
      setCart(await api.foodCartRemove(line.id));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  // No merchant in the URL -> nothing to show but a path back to browsing.
  if (!merchantId) {
    return (
      <PortalShell title={tr('Your cart')} onBack={goBack}>
        <Card className="p-10 text-center max-w-md mx-auto">
          <ShoppingCart className="w-10 h-10 text-brand-grey/40 mx-auto mb-3" />
          <p className="font-bold text-brand-dark">{tr('Your cart is empty')}</p>
          <p className="text-sm text-brand-grey mt-1 mb-4">{tr('Pick a restaurant to start an order.')}</p>
          <Link to="/food" className={btnPrimary}>{tr('Browse restaurants')}</Link>
        </Card>
      </PortalShell>
    );
  }

  const items = cart?.items || [];
  const hasUnavailable = items.some((i) => !i.isAvailable);
  const meetsMin = !!cart?.meetsMinimum;

  return (
    <PortalShell title={tr('Your cart')} onBack={goBack}>
      <div className="food-basket mx-auto pb-28">
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
            {error}
          </div>
        )}

        {waiting && (
          <ScreenSkeleton kind="cart" />
        )}

        {!waiting && cart && items.length === 0 && (
          <Card className="p-10 text-center">
            <ShoppingCart className="w-10 h-10 text-brand-grey/40 mx-auto mb-3" />
            <p className="font-bold text-brand-dark">{tr('Your cart is empty')}</p>
            <p className="text-sm text-brand-grey mt-1 mb-4">{tr('Add some items from the menu first.')}</p>
            <Link to={`/food/r/${merchantId}`} className={btnPrimary}>{tr('Back to the menu')}</Link>
          </Card>
        )}

        {!waiting && cart && items.length > 0 && (
          <div className="checkout-grid">
            <div>
            <Card className="divide-y divide-brand-border mb-4">
              {items.map((line) => (
                <div key={line.id} className="p-4 flex flex-wrap sm:flex-nowrap items-center gap-3">
                  <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                    <p dir="auto" className="font-bold text-brand-dark sm:truncate">{line.name}</p>
                    <p className="text-xs text-brand-grey">
                      {line.sizeLabel && (
                        <span className="inline-block me-1.5 px-1.5 py-0.5 rounded-md bg-brand-orange/10 text-brand-orange-deep font-bold text-[10px] uppercase tracking-wide">
                          {line.sizeLabel}
                        </span>
                      )}
                      {tr('{unitPrice} each', { unitPrice: fmtSAR(line.unitPrice) })}
                    </p>
                    {!line.isAvailable && (
                      <Badge tone="red" className="mt-1">{tr('No longer available')}</Badge>
                    )}
                  </div>
                  <QtyControl line={line} busy={busyId === line.id} onChange={changeQty} />
                  <div className="ms-auto sm:ms-0 min-w-20 text-end font-bold text-brand-dark tabular-nums">
                    {fmtSAR(line.lineTotal)}
                  </div>
                  <button
                    type="button"
                    disabled={busyId === line.id}
                    onClick={() => removeLine(line)}
                    className="p-2 rounded-lg text-brand-grey hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    title={tr('Remove')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </Card>

            {hasUnavailable && (
              <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-sm font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                {tr('Some items became unavailable. Remove them to continue to checkout.')}
              </div>
            )}

            </div>
            <aside>
            <div className="sm-peach p-5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-brand-grey">{tr('Subtotal')}</span>
                <span className="font-mono font-bold tabular-nums"><span className="inline-block price-change" key={cart.subtotal}>{fmtSAR(cart.subtotal)}</span></span>
              </div>
              <div className="flex justify-between">
                <span className="text-brand-grey">{tr('Delivery charge')}</span>
                <span className="font-bold tabular-nums">{fmtSAR(cart.deliveryFee)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-brand-grey">{vatLabel(cart.vatRate)}</span>
                <span className="font-mono font-bold tabular-nums"><span className="inline-block price-change" key={cart.vatAmount}>{fmtSAR(cart.vatAmount)}</span></span>
              </div>
              <div className="flex justify-between pt-2 border-t border-brand-border">
                <span className="font-bold text-brand-dark">{tr('Total')}</span>
                <span className="font-extrabold text-brand-orange-deep tabular-nums">
                  {fmtSAR(cart.total)}
                </span>
              </div>
            </div>

            {/* THE 30 SAR minimum gate */}
            {!meetsMin && (
              <div className="mt-4 p-4 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-amber-800 text-sm">
                    {tr('Add {shortfall} more to reach the {minOrder} minimum', { shortfall: fmtSAR(cart.shortfall), minOrder: fmtSAR(cart.minOrder) })}
                  </p>
                  <p className="text-xs text-amber-700 mt-0.5">
                    {tr('Orders below {minOrder} cannot be checked out.', { minOrder: fmtSAR(cart.minOrder) })}
                  </p>
                </div>
              </div>
            )}
          </aside>
          </div>
        )}
      </div>

      {/* Sticky checkout bar: disabled below the minimum or with dead items */}
      {cart && items.length > 0 && (
        <div className={`${aboveBottomNav()} fixed inset-x-0 z-40 p-3 bg-white/95 backdrop-blur border-t border-brand-border`}>
          <div className="max-w-2xl mx-auto flex gap-2">
            <Link to={`/food/r/${merchantId}`} className={btnGhost + ' shrink-0'}>
              {tr('Add more')}
            </Link>
            <button
              type="button"
              disabled={!meetsMin || hasUnavailable}
              onClick={() => navigate(`/food/checkout?m=${merchantId}`, { state: { fromCart: true } })}
              className={btnPrimary + ' flex-1'}
              title={!meetsMin ? tr('Minimum order is {minOrder}', { minOrder: fmtSAR(cart.minOrder) }) : undefined}
            >
              {meetsMin ? (
                <>{tr('Checkout ·')} <span className="inline-block price-change" key={cart.total}>{fmtSAR(cart.total)}</span> <ArrowRight className="w-4 h-4" /></>
              ) : (
                <>{tr('Add {shortfall} more to checkout', { shortfall: fmtSAR(cart.shortfall) })}</>
              )}
            </button>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
