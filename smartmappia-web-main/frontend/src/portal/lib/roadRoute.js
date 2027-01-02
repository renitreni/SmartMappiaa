// A route is looked up once and shortened as the driver moves along it, so a
// delivery costs a few route lookups instead of one every 100 metres.
const KM_PER_DEG = 111.32;
const OFF_ROUTE_KM = 0.08;
const MIN_MOVE_KM = 0.1;

const valid = (p) => p != null && Number.isFinite(p.lat) && Number.isFinite(p.lng);

// Flat distances in km around `at`. Accurate enough for a city.
function offset(p, at) {
  return {
    x: (p.lng - at.lng) * KM_PER_DEG * Math.cos((at.lat * Math.PI) / 180),
    y: (p.lat - at.lat) * KM_PER_DEG,
  };
}
const gap = (a, b) => { const d = offset(a, b); return Math.hypot(d.x, d.y); };

// The part of the route still ahead of `point`, and how far off it they are.
export function trimRoute(route, point) {
  const coords = route?.coords;
  if (!valid(point) || !coords || coords.length < 2) return { route, offKm: null };

  let best = { offKm: Infinity, index: 0, at: coords[0] };
  for (let i = 0; i < coords.length - 1; i += 1) {
    const a = offset(coords[i], point);
    const b = offset(coords[i + 1], point);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const t = length ? Math.min(1, Math.max(0, -(a.x * dx + a.y * dy) / length)) : 0;
    const offKm = Math.hypot(a.x + t * dx, a.y + t * dy);
    if (offKm < best.offKm) {
      best = {
        offKm,
        index: i,
        at: {
          lat: coords[i].lat + t * (coords[i + 1].lat - coords[i].lat),
          lng: coords[i].lng + t * (coords[i + 1].lng - coords[i].lng),
        },
      };
    }
  }

  const rest = [best.at, ...coords.slice(best.index + 1)];
  const sum = (list) => list.reduce((km, p, i) => (i ? km + gap(p, list[i - 1]) : 0), 0);
  const total = sum(coords);
  const left = total ? sum(rest) / total : 1;
  return {
    offKm: best.offKm,
    route: {
      coords: [{ lat: point.lat, lng: point.lng }, ...rest],
      distanceKm: route.distanceKm == null ? null : route.distanceKm * left,
      durationMin: route.durationMin == null ? null : Math.max(1, Math.round(route.durationMin * left)),
    },
  };
}

// last = { from, toKey } of the previous lookup, or null.
export function needsRoute({ last, toKey, from, route }) {
  if (!last || last.toKey !== toKey) return true;
  // Also covers a driver parked well off the road, who never touches the line.
  if (gap(from, last.from) < MIN_MOVE_KM) return false;
  return !route || trimRoute(route, from).offKm > OFF_ROUTE_KM;
}

export { valid as isRoutePoint };
