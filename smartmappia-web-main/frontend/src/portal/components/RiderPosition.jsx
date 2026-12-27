import { useEffect, useState } from 'react';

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
      {stale ? 'Last known rider location' : 'Rider location'} updated {stale ? Math.floor(seconds / 60) + ' min' : seconds + ' s'} ago
      {fix.accuracy != null && ` (GPS accuracy about ${Math.ceil(fix.accuracy)} m)`}
    </p>
  );
}
