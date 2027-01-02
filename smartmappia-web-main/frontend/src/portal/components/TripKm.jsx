// ---------------------------------------------------------------------
// How far a job is for the driver: to the pickup, on to the drop-off, and
// both together. `trip` comes from the server (backend/lib/tripDistance.js)
// and is null when a place has no map pin, which shows nothing.
//   line: one line of text, for lists. Otherwise three boxes.
// ---------------------------------------------------------------------
import { tr } from '../../lib/i18n.js';

const TO_PICKUP = { food: tr('To restaurant'), shop: tr('To store'), ride: tr('To pickup') };

export default function TripKm({ trip, kind, line = false, className = '' }) {
  if (!trip) return null;
  const parts = [
    [TO_PICKUP[kind] || TO_PICKUP.ride, trip.toPickupKm],
    [kind === 'ride' ? tr('To drop-off') : tr('To customer'), trip.tripKm],
    [tr('Total'), trip.totalKm],
  ].filter(([, km]) => km != null);
  if (!parts.length) return null;
  const km = (value, last) => tr(last && trip.approximate ? 'about {value} km' : '{value} km', { value: value.toFixed(1) });

  if (line) {
    return (
      <p className={`text-xs text-brand-grey ${className}`}>
        {parts.map(([label, value], i) => {
          const last = i === parts.length - 1;
          return (
            <span key={label} className="inline-block">
              {label} <span className={last ? 'font-bold text-brand-dark' : ''}>{km(value, last)}</span>
              {!last && <span className="mx-1">·</span>}
            </span>
          );
        })}
      </p>
    );
  }
  return (
    <dl className={`flex gap-1 rounded-xl bg-white p-2 text-center ${className}`}>
      {parts.map(([label, value], i) => {
        const last = i === parts.length - 1;
        return (
          <div key={label} className="min-w-0 flex-1">
            <dt className="text-[11px] text-brand-grey">{label}</dt>
            <dd className={`text-sm font-black tabular-nums ${last ? 'text-brand-orange-deep' : 'text-brand-dark'}`}>{km(value, last)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
