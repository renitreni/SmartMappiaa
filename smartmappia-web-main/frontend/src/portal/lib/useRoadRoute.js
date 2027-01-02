import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchRoute } from './osrm';
import { isRoutePoint, needsRoute, trimRoute } from './roadRoute';

const near = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits;

// The road route from a moving `from` to `to`: { coords, distanceKm,
// durationMin }, or null while unknown. See roadRoute.js for when it looks up.
export function useRoadRoute(from, to) {
  const [found, setFound] = useState(null); // { toKey, route }
  const last = useRef(null);
  const ready = isRoutePoint(from) && isRoutePoint(to);
  const fromKey = ready ? `${near(from.lat, 4)},${near(from.lng, 4)}` : '';
  const toKey = ready ? `${near(to.lat, 3)},${near(to.lng, 3)}` : '';
  const route = found && found.toKey === toKey ? found.route : null;

  useEffect(() => {
    if (!ready) { last.current = null; return; }
    if (!needsRoute({ last: last.current, toKey, from, route })) return;
    const lookup = { from: { lat: from.lat, lng: from.lng }, toKey };
    last.current = lookup;
    fetchRoute(from, to).then((next) => {
      // A failed lookup keeps the old line; a newer lookup wins.
      if (next && last.current === lookup) setFound({ toKey, route: next });
    });
    // from/to are read through their rounded keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromKey, toKey]);

  return useMemo(
    () => (route && ready ? trimRoute(route, from).route : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [route, fromKey]
  );
}
