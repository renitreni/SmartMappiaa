import { useOrderStatus } from '../components/useOrderStatus';
import { ScreenSkeleton, useLoadingGate } from '../components/Loading';
// ---------------------------------------------------------------------
// Food Delivery — order history: /food/orders
// Past + live orders with status badges, Track, and Order again.
// ---------------------------------------------------------------------
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UtensilsCrossed, RefreshCw, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { FOOD_ORDER_STATUS, fmtSAR, foodStatusMeta, foodPaymentMeta } from '../lib/constants';
import { PortalShell, Card, Badge, btnPrimary, btnGhost } from '../components/ui';
import { LOCALE, tr } from '../../lib/i18n.js';

export default function FoodOrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);
  const { visible, navigation } = useOrderStatus(orders, FOOD_ORDER_STATUS);
  const waiting = useLoadingGate(!orders && !error) && !error;

  async function load() {
    setError(null);
    try {
      setOrders((await api.foodOrders()).orders || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  return (
    <PortalShell title={tr('My food orders')} onBack={() => navigate('/food')}>
      {!waiting && !error && orders?.length > 0 && navigation}
      <div className="orders-grid">
        {error && (
          <Card className="p-6 text-center">
            <p className="text-brand-dark font-bold mb-1">{tr('Could not load your orders')}</p>
            <p className="text-sm text-brand-grey mb-4">{error}</p>
            <button type="button" onClick={load} className={btnPrimary}>
              <RefreshCw className="w-4 h-4" /> {tr('Try again')}
            </button>
          </Card>
        )}

        {waiting && (
          <ScreenSkeleton kind="orders" />
        )}

        {!waiting && orders && orders.length === 0 && (
          <Card className="p-10 text-center">
            <UtensilsCrossed className="w-10 h-10 text-brand-grey/40 mx-auto mb-3" />
            <p className="font-bold text-brand-dark">{tr('No orders yet')}</p>
            <p className="text-sm text-brand-grey mt-1 mb-4">{tr('Hungry? Your first order is a tap away.')}</p>
            <Link to="/food" className={btnPrimary}>{tr('Browse restaurants')}</Link>
          </Card>
        )}

        {!waiting && visible.map((order) => {
          const status = foodStatusMeta(order.status);
          const pay = foodPaymentMeta(order.payment_status);
          const live = !['delivered', 'cancelled', 'rejected'].includes(order.status);
          return (
            <Card key={order.order_code} className="p-4">
              <div className="order-summary flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-extrabold text-brand-black truncate">
                    {order.merchants?.name || tr('Restaurant')}
                  </p>
                  <p className="text-xs text-brand-grey font-mono wrap-anywhere">{order.order_code}</p>
                </div>
                <div className="text-end shrink-0">
                  <p className="font-extrabold text-brand-orange-deep tabular-nums">{fmtSAR(order.total)}</p>
                  <p className="text-[11px] text-brand-grey">{new Date(order.created_at).toLocaleString(LOCALE)}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 mt-3 flex-wrap max-md:mt-4 max-md:gap-y-4">
                <Badge tone={status.tone}>{status.label}</Badge>
                <Badge tone={pay.tone}>{pay.label}</Badge>
                <div className="ms-auto flex gap-2 max-md:w-full max-md:justify-end max-md:flex-wrap max-md:gap-3">
                  {order.merchants?.id && (
                    <Link to={`/food/r/${order.merchants.id}`} className={btnGhost + ' !py-2 !px-3.5 !text-xs'}>
                      {tr('Order again')}
                    </Link>
                  )}
                  <Link
                    to={`/food/track/${order.order_code}`}
                    className={(live ? btnPrimary : btnGhost) + ' !py-2 !px-3.5 !text-xs'}
                  >
                    {live ? tr('Track') : tr('View')} <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </PortalShell>
  );
}
