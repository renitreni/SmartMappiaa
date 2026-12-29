// What a customer sees when they tap one of their orders or trips.
import { useCallback } from 'react';
import { api } from '../lib/api';
import { FOOD_PAYMENT_METHODS, fmtSAR } from '../lib/constants';
import { Badge } from '../components/ui';
import { placeText, useDetails, when } from '../lib/records';
import { RecordDialog, Details, Loading, Photos } from '../components/RecordDialog';

const RIDE_METHOD = { stcpay_manual: 'STC Pay / bank transfer', cash: 'Cash', tap: 'Card' };
const place = (r, side) => placeText({
  address: r[`${side}_address`], street: r[`${side}_street`], building: r[`${side}_building`],
});
const money = (value) => (Number(value) > 0 ? fmtSAR(value) : null);
const time = (value) => (value ? when(value) : null);
const km = (value) => (Number(value) > 0 ? `${Number(value).toFixed(1)} km` : null);

function RideDetails({ ride }) {
  return (
    <>
      <Details title="Trip" rows={[
        ['From', place(ride, 'pickup')],
        ['To', place(ride, 'dropoff')],
        ['Distance', km(ride.distance_km)],
        ['Driver', ride.driver_name],
        ['Pickup time', time(ride.pickup_datetime)],
        ['Booked', time(ride.created_at)],
      ]} />
      <Details title="Payment" rows={[
        ['Fare', money(ride.fare_amount)],
        ['Extra distance', money(ride.distance_surcharge)],
        ['VAT', money(ride.vat_amount)],
        ['Paid with', RIDE_METHOD[ride.payment_method] || ride.payment_method],
        ['Total', fmtSAR(ride.total_amount ?? ride.fare_amount), true],
      ]} />
    </>
  );
}

function FoodDetails({ code, completed }) {
  const load = useCallback(async () => {
    const [full, photos] = await Promise.all([
      api.foodOrder(code),
      completed ? api.foodOrderPhotos(code).catch(() => null) : null,
    ]);
    return { ...full, photos };
  }, [code, completed]);
  const { data, error, retry } = useDetails(load);
  if (!data) return <Loading error={error} retry={retry} />;
  const { order, items, merchant, rider, photos } = data;
  return (
    <>
      <Details title="Items" items rows={items.map((i) => [
        `${i.quantity} × ${i.name_snapshot}${i.size_snapshot ? ` (${i.size_snapshot})` : ''}`,
        fmtSAR(i.line_total),
      ])} />
      <Details title="Payment" rows={[
        ['Food', fmtSAR(order.subtotal)],
        ['Delivery', fmtSAR(order.delivery_fee)],
        ['VAT', money(order.vat_amount)],
        ['Paid with', FOOD_PAYMENT_METHODS[order.payment_method] || order.payment_method],
        ['Total', fmtSAR(order.total), true],
      ]} />
      <Details title="Delivery" rows={[
        ['From', merchant && placeText(merchant)],
        ['To', place(order, 'delivery')],
        ['Distance', km(order.distance_km)],
        ['Driver', rider?.name],
        ['Ordered', time(order.created_at)],
        ['Accepted', time(order.accepted_at)],
        ['Delivered', time(order.delivered_at)],
        ['Reason', order.reject_reason],
      ]} />
      <Photos photos={photos} />
    </>
  );
}

export default function TransactionDialog({ row, onClose }) {
  return (
    <RecordDialog title={row.title} code={row.code} onClose={onClose}>
      <div className="flex gap-2 flex-wrap">
        <Badge tone={row.statusTone}>{row.statusLabel}</Badge>
        <Badge tone={row.payTone}>{row.payLabel}</Badge>
      </div>
      {row.service === 'ride'
        ? <RideDetails ride={row.raw} />
        : <FoodDetails code={row.code} completed={row.completed} />}
    </RecordDialog>
  );
}
