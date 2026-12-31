import { useEffect, useState } from 'react';
import { tr } from '../../lib/i18n.js';

export default function RiderPosition({ fix }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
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
