import { useEffect, useState } from 'react';
import { tr } from '../../lib/i18n.js';

function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// Shown instead of the map when the driver has a job but their phone has not
// sent a position for a while, for example while another app is open.
export function RiderPaused({ lastSeenAt }) {
  const now = useNow();
  const minutes = Math.floor((now - Date.parse(lastSeenAt)) / 60000);
  if (!Number.isFinite(minutes)) return null;
  return (
    <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-800">
      {minutes >= 1 && minutes < 60
        ? tr('Your rider\'s location is paused. Last seen {minutes} min ago.', { minutes })
        : tr('Your rider\'s location is paused.')}{' '}
      <span className="font-medium">{tr('The map comes back when their phone sends it again.')}</span>
    </p>
  );
}

export default function RiderPosition({ fix }) {
  const now = useNow();
  if (!fix) return null;
  const seconds = Math.max(0, Math.floor((now - Date.parse(fix.at)) / 1000));
  const stale = seconds >= 60;
  return (
    <p className={`px-3 py-2 text-xs font-bold ${stale ? 'bg-amber-50 text-amber-800' : 'text-brand-dark'}`}>
      {tr('{value} updated {value2} ago', { value: stale ? tr('Last known rider location') : tr('Rider location'), value2: stale ? Math.floor(seconds / 60) + ` ${tr('min')}` : seconds + ` ${tr('s')}` })}
      {fix.accuracy != null && ` ${tr('(GPS accuracy about {accuracy} m)', { accuracy: Math.ceil(fix.accuracy) })}`}
    </p>
  );
}
