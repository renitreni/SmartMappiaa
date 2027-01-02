// ---------------------------------------------------------------------
// The km a driver will drive for a job: to the pickup, and on to the
// drop-off. Shown before they accept and kept with the finished job.
//
// Display only. Prices use the straight-line distance (deliveryPricing.js)
// and never read anything from here.
//
// Every lookup may cost money, so both parts are remembered:
//   - pickup to drop-off: once per job, the same for every driver
//   - driver to pickup:   once per driver and job, until they moved 500 m
// The offer list is polled every few seconds and must not ask again.
// ---------------------------------------------------------------------
const database = require('./database/pool');
const { computeRoute } = require('./googleRoutes');
const { haversineKm } = require('./geo');
const { latestDriverFix } = require('./tracking');

const MOVED_KM = 0.5;
const RETRY_MS = 60 * 1000;
const PATIENCE_MS = 1500;
const MAX_ENTRIES = 1000;

const trips = new Map(); // job + both pins -> entry
const legs = new Map(); // driver + job -> entry

const round1 = (n) => Math.round(n * 10) / 10;

// A usable pin, or null. Number(null) is 0, so null is checked first.
function point(lat, lng) {
  if (lat == null || lng == null || lat === '' || lng === '') return null;
  const p = { lat: Number(lat), lng: Number(lng) };
  return Number.isFinite(p.lat) && Number.isFinite(p.lng) ? p : null;
}

const straight = (from, to) => ({ km: round1(haversineKm(from, to)), approximate: true });

async function roadKm(from, to) {
  const route = await computeRoute({ from, to });
  if (!route.ok || route.approximate || !Number.isFinite(route.distanceMeters)) return straight(from, to);
  return { km: round1(route.distanceMeters / 1000), approximate: false };
}

// The promise is stored, so requests arriving together share one lookup.
function remember(map, key, from, to) {
  if (map.size >= MAX_ENTRIES) map.delete(map.keys().next().value);
  const entry = { from, expiresAt: Infinity };
  entry.value = roadKm(from, to).then((result) => {
    // A failed lookup is tried again after a minute.
    if (result.approximate) entry.expiresAt = Date.now() + RETRY_MS;
    return result;
  });
  map.set(key, entry);
  return entry.value;
}

// An offer lasts 30 seconds, so a slow map service must not keep it from the
// driver: show the straight line now, and the road on the next refresh.
function inTime(lookup, from, to) {
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(() => resolve(straight(from, to)), PATIENCE_MS); });
  return Promise.race([lookup, late]).finally(() => clearTimeout(timer));
}

const usable = (entry) => entry && Date.now() < entry.expiresAt;
const pin = (p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;

// job = { kind, code, pickup, dropoff }, here = the driver's position or null.
// lookup: false never asks the map service, for the far end of a long list.
// patient: true waits for the map service, when nobody is looking at a screen.
//
// Returns { toPickupKm, tripKm, totalKm, approximate }, each km null when a pin
// is missing, or null without a pickup pin.
async function tripDistance(job, driverId, here, { lookup = true, patient = false } = {}) {
  const { pickup, dropoff } = job;
  if (!pickup) return null;
  const id = `${job.kind}:${job.code}`;

  const wait = (value, from, to) => (patient ? value : inTime(value, from, to));

  let trip = null;
  if (dropoff) {
    const key = `${id}|${pin(pickup)}|${pin(dropoff)}`;
    const known = trips.get(key);
    if (usable(known)) trip = wait(known.value, pickup, dropoff);
    else trip = lookup ? wait(remember(trips, key, pickup, dropoff), pickup, dropoff) : straight(pickup, dropoff);
  }

  let leg = null;
  if (here) {
    const key = `${driverId}|${id}|${pin(pickup)}`;
    const known = legs.get(key);
    if (usable(known) && haversineKm(known.from, here) < MOVED_KM) leg = wait(known.value, here, pickup);
    else leg = lookup ? wait(remember(legs, key, here, pickup), here, pickup) : straight(here, pickup);
  }

  [trip, leg] = await Promise.all([trip, leg]);
  if (!trip && !leg) return null;
  return {
    toPickupKm: leg ? leg.km : null,
    tripKm: trip ? trip.km : null,
    totalKm: trip && leg ? round1(trip.km + leg.km) : null,
    approximate: Boolean(trip?.approximate || leg?.approximate),
  };
}

// For a list sorted nearest first: road distances for the first few jobs only.
function tripDistances(jobs, driverId, here, lookups = 5) {
  return Promise.all(jobs.map((job, i) => tripDistance(job, driverId, here, { lookup: i < lookups })));
}

const JOB_PINS = {
  food: `SELECT m.lat AS pickup_lat,m.lng AS pickup_lng,o.delivery_lat AS dropoff_lat,o.delivery_lng AS dropoff_lng
    FROM public.orders o JOIN public.merchants m ON m.id=o.merchant_id WHERE o.order_code=$1`,
  shop: `SELECT m.lat AS pickup_lat,m.lng AS pickup_lng,o.delivery_lat AS dropoff_lat,o.delivery_lng AS dropoff_lng
    FROM public.shop_orders o JOIN public.merchants m ON m.id=o.merchant_id WHERE o.order_code=$1`,
  ride: `SELECT pickup_lat,pickup_lng,dropoff_lat,dropoff_lng FROM public.bookings WHERE booking_code=$1`,
};

// Keep the numbers with the job. Call it after the driver has the job and do
// not wait for it: a slow map service must never hold up accepting.
async function saveJobDistance(kind, code, driverId) {
  try {
    const { rows } = await database.query(JOB_PINS[kind], [code]);
    if (!rows[0]) return;
    const r = rows[0];
    const fix = await latestDriverFix(driverId);
    const trip = await tripDistance({
      kind, code, pickup: point(r.pickup_lat, r.pickup_lng), dropoff: point(r.dropoff_lat, r.dropoff_lng),
    }, driverId, fix && point(fix.lat, fix.lng), { patient: true });
    if (!trip) return;
    await database.query(
      `INSERT INTO public.job_distances(kind,code,driver_id,to_pickup_km,trip_km,approximate)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (kind,code,driver_id) DO UPDATE SET to_pickup_km=$4,trip_km=$5,approximate=$6`,
      [kind, code, driverId, trip.toPickupKm, trip.tripKm, trip.approximate ? 1 : 0]);
  } catch (error) {
    console.error('saveJobDistance error:', error.message || error);
  }
}

// Columns and join for reading them back. Arguments are SQL column names.
const SAVED_COLUMNS = 'jd.to_pickup_km,jd.trip_km,jd.approximate AS km_approximate';
const savedJoin = (kind, code, driver) =>
  `LEFT JOIN public.job_distances jd ON jd.kind='${kind}' AND jd.code=${code} AND jd.driver_id=${driver}`;

function savedTrip(row) {
  const km = (v) => (v == null ? null : Number(v));
  const toPickupKm = km(row.to_pickup_km);
  const tripKm = km(row.trip_km);
  if (toPickupKm == null && tripKm == null) return null;
  return {
    toPickupKm,
    tripKm,
    totalKm: toPickupKm != null && tripKm != null ? round1(toPickupKm + tripKm) : null,
    approximate: Number(row.km_approximate) === 1,
  };
}

// Tests only.
function _clearTripCache() {
  trips.clear();
  legs.clear();
}

module.exports = {
  tripDistance, tripDistances, saveJobDistance, savedTrip, savedJoin, SAVED_COLUMNS, point, _clearTripCache,
};
