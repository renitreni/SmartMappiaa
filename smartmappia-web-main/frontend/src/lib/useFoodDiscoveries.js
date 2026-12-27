import { useEffect, useState } from 'react';
import { api } from '../portal/lib/api';

const EMPTY = { cravings: [], dishes: [] };
let request = null;

// Shared by the hero and both rows, so one page load makes one request. The
// sections are extras: when this fails they simply do not appear.
export function useFoodDiscoveries() {
  const [data, setData] = useState(EMPTY);
  useEffect(() => {
    let alive = true;
    request ??= api.foodDiscover().catch(() => { request = null; return EMPTY; });
    request.then((next) => { if (alive) setData({ ...EMPTY, ...next }); });
    return () => { alive = false; };
  }, []);
  return data;
}
