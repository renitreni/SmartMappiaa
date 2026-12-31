import { ScreenSkeleton, useLoadingGate } from '../components/Loading';
// ---------------------------------------------------------------------
// Ecommerce — checkout: /shop/checkout?s=<storeId>
//
// Two steps in one component: address + contact + payment method, then
// (once the order exists) the shared PaymentPanel.
//
// The server recomputes every number and re-checks stock inside one
// transaction, so this page only collects input and renders the server's
// answer. Three failures it must handle specifically:
//   422 min_order / outside_radius  -> explain and send them back to the cart
//   409 out_of_stock                -> name the product, send them to the cart
// ---------------------------------------------------------------------
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Banknote, Smartphone, AlertTriangle, CreditCard } from 'lucide-react';
import useCardAvailable from '../lib/useCardAvailable';
import useTransferMethod from '../lib/useTransferMethod';
import { api } from '../lib/api';
import { useAuth } from '../lib/AuthProvider';
import { fmtSAR } from '../lib/constants';
import { PortalShell, Card, Field, inputClass, btnPrimary } from '../components/ui';
import LocationPicker from '../components/LocationPicker';
import PaymentPanel from '../food/PaymentPanel';
import { tr } from '../../lib/i18n.js';

const PAY_METHODS = [
  {
    id: 'stcpay',
    label: tr('STC Pay'),
    hint: tr('Transfer now and upload the receipt.'),
    icon: Smartphone,
  },
  {
    id: 'cash',
    label: tr('Cash on delivery'),
    hint: tr('Pay your rider when the order arrives.'),
    icon: Banknote,
  },
];

// See the note in food/FoodCheckoutPage.jsx - same rule, same server check.
const CARD_METHOD = {
  id: 'tap',
  label: tr('Card'),
  hint: tr('Pay now with a card, Apple Pay or mada'),
  icon: CreditCard,
};

export default function ShopCheckoutPage() {
  // Card is offered only when the gateway is live; the server re-checks on
  // create, because a picker is a suggestion and a stale tab is not evidence.
  const cardOn = useCardAvailable();
  const manualMethods = useTransferMethod(PAY_METHODS, 'shop');
  const payMethods = cardOn ? [...manualMethods, CARD_METHOD] : manualMethods;
  const [params] = useSearchParams();
  const storeId = params.get('s') || '';
  const navigate = useNavigate();
  const { state } = useLocation();
  function returnToCart() {
    if (state?.fromCart) navigate(-1);
    else navigate(`/shop/cart?s=${storeId}`, { replace: true });
  }
  const { profile } = useAuth();

  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [address, setAddress] = useState('');
  const [point, setPoint] = useState(null);
  const [street, setStreet] = useState('');
  const [buildingNumber, setBuildingNumber] = useState('');
  const [phone, setPhone] = useState(profile?.mobile || '');
  const [method, setMethod] = useState('stcpay');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const waiting = useLoadingGate(loading && !error) && !error;
  const [placedCode, setPlacedCode] = useState(null);

  // One key per mounted checkout: a double-tap or a network retry can never
  // create two orders — which for this vertical also means it can never
  // reserve the same stock twice.
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  useEffect(() => {
    if (!storeId) {
      setLoading(false);
      return;
    }
    api
      .shopCart(storeId)
      .then(setCart)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [storeId]);

  useEffect(() => {
    if (profile?.mobile && !phone) setPhone(profile.mobile);
  }, [profile]); // eslint-disable-line react-hooks/exhaustive-deps

  async function placeOrder() {
    if (!address.trim()) return setError(tr('Please set your delivery address.'));
    if (!point) return setError(tr('Please drop a pin on your delivery location.'));
    if (!street.trim() || !buildingNumber.trim()) {
      return setError(tr('Please enter the street and building / house number so the rider can find you.'));
    }

    setError(null);
    setBusy(true);
    try {
      const order = await api.shopCheckout(
        {
          merchant_id: storeId,
          delivery_address: address.trim(),
          delivery_lat: point.lat,
          delivery_lng: point.lng,
          delivery_street: street.trim(),
          delivery_building: buildingNumber.trim(),
          contact_phone: phone || null,
          payment_method: method,
        },
        idempotencyKey
      );
      // Cash orders are done here — nothing to pay online.
      if (method === 'cash') {
        navigate(`/shop/track/${order.orderCode}`);
        return;
      }
      setPlacedCode(order.orderCode);
    } catch (err) {
      // The server sends a human sentence for every one of these; show it
      // as-is rather than inventing our own copy.
      setError(err.message);
      if (err.status === 409 || err.status === 422) {
        setTimeout(returnToCart, 2500);
      }
    } finally {
      setBusy(false);
    }
  }

  if (waiting || loading) {
    return (
      <PortalShell title={tr('Checkout')}>
        <ScreenSkeleton kind="checkout" />
      </PortalShell>
    );
  }

  // Step 2 — the order exists, collect payment.
  if (placedCode) {
    return (
      <PortalShell title={tr('Payment')} subtitle={tr('Order {placedCode}', { placedCode })}>
        <PaymentPanel
          code={placedCode}
          vertical="shop"
          onPaid={() => navigate(`/shop/track/${placedCode}`)}
        />
        <button
          onClick={() => navigate(`/shop/track/${placedCode}`)}
          className="w-full mt-3 text-sm font-bold text-brand-grey"
        >
          {tr('Pay later — track my order')}
        </button>
      </PortalShell>
    );
  }

  return (
    <PortalShell title={tr('Checkout')} onBack={returnToCart}>
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium flex gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="checkout-grid">
        <div>
      <Card className="p-4 mb-4">
        <LocationPicker
          label={tr('Delivery address')}
          placeholder={tr('Search nearby places, streets, or districts')}
          address={address}
          coords={point}
          street={street}
          buildingNumber={buildingNumber}
          requireStreetAndBuilding
          onChange={({ address: nextAddress, coords: nextCoords, street: nextStreet, buildingNumber: nextBuilding }) => {
            setAddress(nextAddress || '');
            setPoint(nextCoords || null);
            setStreet(nextStreet || '');
            setBuildingNumber(nextBuilding || '');
          }}
        />
      </Card>

      <Card className="p-4 mb-4">
        <Field label={tr('Contact number')}>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="05XXXXXXXX"
            className={inputClass}
            inputMode="tel"
          />
        </Field>
      </Card>

      <p className="font-bold text-brand-black mb-2">{tr('Payment method')}</p>
      <div className="space-y-2 mb-4">
        {payMethods.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              onClick={() => setMethod(m.id)}
              className={`w-full flex items-center gap-3 p-3 rounded-xl border text-start transition-colors ${
                method === m.id ? 'border-brand-orange bg-brand-warm' : 'border-brand-border bg-white'
              }`}
            >
              <span className="w-9 h-9 rounded-lg bg-brand-surface flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-brand-dark" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="font-bold text-brand-black block">{m.label}</span>
                <span className="text-xs text-brand-grey">{m.hint}</span>
              </span>
              <span
                className={`w-4 h-4 rounded-full border-2 shrink-0 ${
                  method === m.id ? 'border-brand-orange bg-brand-orange' : 'border-brand-border'
                }`}
              />
            </button>
          );
        })}
      </div>

        </div>
        <aside>
      {cart && (
        <Card className="p-4 space-y-2 text-sm mb-4">
          <div className="flex justify-between">
            <span className="text-brand-grey">
              {tr('Subtotal ({reduce} items)', { reduce: (cart.items || []).reduce((n, i) => n + i.quantity, 0) })}
            </span>
            <span className="font-bold">{fmtSAR(cart.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-brand-grey">{tr('Delivery')}</span>
            <span className="font-bold">{fmtSAR(cart.deliveryFee)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-brand-grey">VAT ({Math.round((cart.vatRate || 0) * 100)}%)</span>
            <span className="font-bold">{fmtSAR(cart.vatAmount)}</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-brand-border">
            <span className="font-black text-brand-black">{tr('Total')}</span>
            <span className="font-black text-brand-orange">{fmtSAR(cart.total)}</span>
          </div>
        </Card>
      )}

      <button onClick={placeOrder} disabled={busy} className={btnPrimary + ' w-full disabled:opacity-50'}>
        {busy ? <span role="status" className="pending-label">{tr('Placing your order…')}</span> : tr('Place order')}
      </button>
        </aside>
      </div>
    </PortalShell>
  );
}
