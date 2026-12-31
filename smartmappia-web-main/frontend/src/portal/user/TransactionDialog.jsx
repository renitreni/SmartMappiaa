// What a customer sees when they tap one of their orders or trips.
import { useCallback } from 'react';
import { api } from '../lib/api';
import { FOOD_PAYMENT_METHODS, fmtSAR } from '../lib/constants';
import { Badge } from '../components/ui';
import { placeText, useDetails, when } from '../lib/records';
import { RecordDialog, Details, Loading, Photos } from '../components/RecordDialog';
import { tr } from '../../lib/i18n.js';

const RIDE_METHOD = { stcpay_manual: tr('STC Pay / bank transfer'), cash: tr('Cash'), tap: tr('Card') };
const place = (r, side) => placeText({
  address: r[`${side}_address`], street: r[`${side}_street`], building: r[`${side}_building`],
});
const money = (value) => (Number(value) > 0 ? fmtSAR(value) : null);
const time = (value) => (value ? when(value) : null);
const km = (value) => (Number(value) > 0 ? tr('{value} km', { value: Number(value).toFixed(1) }) : null);

function RideDetails({ ride }) {
  return (
    <>
      <Details title={tr('Trip')} rows={[
        [tr('From'), place(ride, 'pickup')],
        [tr('To'), place(ride, 'dropoff')],
        [tr('Distance'), km(ride.distance_km)],
        [tr('Driver'), ride.driver_name],
        [tr('Pickup time'), time(ride.pickup_datetime)],
        [tr('Booked'), time(ride.created_at)],
      ]} />
      <Details title={tr('Payment')} rows={[
        [tr('Fare'), money(ride.fare_amount)],
        [tr('Extra distance'), money(ride.distance_surcharge)],
        ['VAT', money(ride.vat_amount)],
        [tr('Paid with'), RIDE_METHOD[ride.payment_method] || ride.payment_method],
        [tr('Total'), fmtSAR(ride.total_amount ?? ride.fare_amount), true],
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
      <Details title={tr('Items')} items rows={items.map((i) => [
        `${i.quantity} × ${i.name_snapshot}${i.size_snapshot ? ` (${i.size_snapshot})` : ''}`,
        fmtSAR(i.line_total),
      ])} />
      <Details title={tr('Payment')} rows={[
        [tr('Food'), fmtSAR(order.subtotal)],
        [tr('Delivery'), fmtSAR(order.delivery_fee)],
        ['VAT', money(order.vat_amount)],
        [tr('Paid with'), FOOD_PAYMENT_METHODS[order.payment_method] || order.payment_method],
        [tr('Total'), fmtSAR(order.total), true],
      ]} />
      <Details title={tr('Delivery')} rows={[
        [tr('From'), merchant && placeText(merchant)],
        [tr('To'), place(order, 'delivery')],
        [tr('Distance'), km(order.distance_km)],
        [tr('Driver'), rider?.name],
        [tr('Ordered'), time(order.created_at)],
        [tr('Accepted'), time(order.accepted_at)],
        [tr('Delivered'), time(order.delivered_at)],
        [tr('Reason'), order.reject_reason],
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
