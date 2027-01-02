// ---------------------------------------------------------------------

// Driver portal (Grab-style). Identity comes from the signed-in API

// session; a driver must be admin-approved before they can go online.

// ---------------------------------------------------------------------

import { useCallback, useEffect, useRef, useState } from 'react';

import {

  Power,

  MessageCircle,

  MapPin,

  Flag,

  Navigation,

  Check,

  ShieldAlert,

  User,

  Radio,

  Clock,

  ChevronRight,

  Utensils,

  ShoppingBag,

} from 'lucide-react';

import { Link } from 'react-router-dom';
import { api } from '../lib/api';

import { useAuth } from '../lib/AuthProvider';

import { getCurrentPositionOnce, useGeolocation, haversineKm, etaMinutes, movementFrom, bearingDeg, parseCoord, resolveCoordsFromAddress } from '../lib/geo';

import { useBroadcast } from '../lib/useBroadcast';

import { realtimeEnabled } from '../lib/gatewayClient';

import DriverVerification from './DriverVerification';

import DriverDispatch, { KeepOpenNote } from './DriverDispatch';
import { isNativeApp } from '../lib/platformView';
import { syncDriverTracking } from '../lib/driverTracking';
import { forgetOnline, rememberOnline, wasOnline } from './onlineState';

import { whatsappLink, googleMapsNavLink } from '../lib/constants';
import { formatAddressDetail } from '../lib/address';
import { confirmAction, notifyAlert } from '../lib/notify';

import { PortalShell, Card, Badge, Spinner, btnPrimary } from '../components/ui';
import TripKm from '../components/TripKm';

import RoutedRideMap from '../components/RoutedRideMap';
import { tr, isRTL } from '../../lib/i18n.js';



const ACTIVE = ['accepted', 'on_the_way', 'arrived', 'started'];

// How often the device posts GPS. Fast enough that the customer's map has a
// fix to glide toward at all times — the previous 12s left their marker
// visibly frozen between updates. The backend throttles what it stores and
// re-broadcasts, so a quicker ping here does not multiply database rows or
// Realtime messages. Stays under the 30/min POST /location rate limit.
const PING_MS = 4000;
// The phone app also sends from its background service, every 8 seconds.
const NATIVE_PING_MS = 12000;

// The open-ride feed. Unchanged: new requests do not appear fast enough to
// justify polling it at GPS cadence.
const AVAILABLE_POLL_MS = 12000;

// Driver service-type preferences (profiles.service_types, migration 0020).
// 'shop' = Ecommerce. Live since the dispatch cascade learned a third job
// kind; the rider queue merges food and shop deliveries.
const ALL_SERVICES = ['pick_drop', 'food', 'shop'];

const SERVICE_OPTIONS = [
  { id: 'pick_drop', label: tr('Pick & Drop'), subtitle: tr('Airport rides'), icon: Navigation },
  { id: 'food', label: tr('Food delivery'), subtitle: tr('Restaurant orders'), icon: Utensils },
  { id: 'shop', label: tr('Ecommerce'), subtitle: tr('Store and parcel orders'), icon: ShoppingBag },
];

const RIDE_STEPS = [

  { key: 'accepted', label: tr('Accepted') },

  { key: 'on_the_way', label: tr('En route') },

  { key: 'arrived', label: tr('Arrived') },

  { key: 'started', label: tr('On trip') },

];

const NEXT = {

  accepted: { status: 'on_the_way', label: tr('Start heading to pickup') },

  on_the_way: { status: 'arrived', label: tr('I\'ve arrived at pickup') },

  arrived: { status: 'started', label: tr('Start trip to drop-off') },

  started: { status: 'completed', label: tr('Complete trip') },

};

const STATUS_LABELS = {

  accepted: tr('New ride accepted'),

  on_the_way: tr('Heading to client'),

  arrived: tr('Waiting at pickup'),

  started: tr('Trip in progress'),

};



// A coordinate pair only if BOTH sides are really present. Deliberately does
// not fall back to resolveCoordsFromAddress: this feeds the navigation deep
// link, where an invented centroid would send a driver to the wrong street.
function exactPoint(lat, lng) {

  const la = parseCoord(lat);

  const ln = parseCoord(lng);

  return la != null && ln != null ? { lat: la, lng: ln } : null;

}



function normRide(r) {

  if (!r) return null;

  const pickupAddress = r.pickupAddress || r.pickup_address;

  const dropoffAddress = r.dropoffAddress || r.dropoff_address;

  // The coordinates EXACTLY as the customer picked them — parsed, never
  // guessed. Null when the booking genuinely has no pin.
  const pickupExact = exactPoint(r.pickupLat ?? r.pickup_lat, r.pickupLng ?? r.pickup_lng);

  const dropoffExact = exactPoint(r.dropoffLat ?? r.dropoff_lat, r.dropoffLng ?? r.dropoff_lng);

  // ...and the map's version, which falls back to an airport / district /
  // city centroid so an unpinned booking still renders something. Fine for a
  // marker, NEVER for navigation — see googleMapsNavLink in lib/constants.js.

  const pickupCoords = resolveCoordsFromAddress(

    pickupAddress,

    parseCoord(r.pickupLat ?? r.pickup_lat),

    parseCoord(r.pickupLng ?? r.pickup_lng)

  );

  const dropoffCoords = resolveCoordsFromAddress(

    dropoffAddress,

    parseCoord(r.dropoffLat ?? r.dropoff_lat),

    parseCoord(r.dropoffLng ?? r.dropoff_lng)

  );

  return {

    pickupExact,

    dropoffExact,

    bookingCode: r.bookingCode || r.booking_code,

    tripType: r.tripType || r.trip_type,

    airportTerminal: r.airportTerminal || r.airport_terminal,

    pickupAddress,

    // What the driver reads on screen: building/street first, then the
    // geocoded address. Navigation still uses the coords, never this string.
    pickupDisplay: formatAddressDetail({
      street: r.pickupStreet || r.pickup_street,
      building: r.pickupBuilding || r.pickup_building,
      address: pickupAddress,
    }),

    pickupLat: pickupCoords?.lat ?? null,

    pickupLng: pickupCoords?.lng ?? null,

    dropoffAddress,

    dropoffDisplay: formatAddressDetail({
      street: r.dropoffStreet || r.dropoff_street,
      building: r.dropoffBuilding || r.dropoff_building,
      address: dropoffAddress,
    }),

    dropoffLat: dropoffCoords?.lat ?? null,

    dropoffLng: dropoffCoords?.lng ?? null,

    fareAmount: r.fareAmount ?? r.fare_amount,

    trip: r.trip || null,

    passengerName: r.passengerName || r.passenger_name,

    passengerWhatsapp: r.passengerWhatsapp || r.passenger_whatsapp,

    driverRideStatus: r.driverRideStatus || r.driver_ride_status,

    bookingStatus: r.bookingStatus || r.booking_status,

  };

}



function RideProgress({ status }) {

  const idx = RIDE_STEPS.findIndex((s) => s.key === status);

  return (

    <div className="driver-step-track mb-4">

      {RIDE_STEPS.map((step, i) => (

        <div key={step.key} className="space-y-1.5">

          <div

            className={`driver-step-bar ${i <= idx ? (i === idx ? 'is-active' : 'is-done') : ''}`}

            title={step.label}

          />

          <span className={`block text-[9px] font-bold uppercase tracking-wide truncate ${

            i <= idx ? 'text-brand-orange' : 'text-brand-grey/70'

          }`}

          >

            {step.label}

          </span>

        </div>

      ))}

    </div>

  );

}



function OnlineToggle({ online, coords, driverMove, onToggle }) {

  return (

    <div className={`flex items-center justify-between gap-3 px-4 py-4 text-white sm:px-5 ${online ? 'bg-linear-to-r from-emerald-950 to-teal-800' : 'bg-linear-to-r from-slate-950 to-slate-800'}`}>

      <div className="flex items-center gap-3 min-w-0">

        <div className={`relative w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 transition-colors ${

          online ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30' : 'bg-pure-white/15 text-white/80'

        }`}

        >

          <Power className="w-5 h-5" />

          {online && (

            <span className="absolute -top-0.5 -end-0.5 w-3 h-3 rounded-full bg-white border-2 border-emerald-500 admin-live-dot" />

          )}

        </div>

        <div className="min-w-0">

          <div className="font-extrabold text-white text-sm leading-tight">

            {online ? tr('You are online') : tr('You are offline')}

          </div>

          <div className="text-xs text-white/85 mt-1 font-medium">

            {online

              ? coords

                ? driverMove.moving && driverMove.speedKmh != null

                  ? tr('Moving · ~{speedKmh} km/h', { speedKmh: Math.round(driverMove.speedKmh) })

                  : tr('Ready for rides · GPS active')

                : tr('Locating you…')

              : tr('Go online to receive requests')}

          </div>

        </div>

      </div>

      <button

        type="button"

        onClick={onToggle}

        className={`shrink-0 px-4 min-h-11 rounded-full text-sm font-bold transition-all cursor-pointer ${

          online

            ? 'bg-emerald-50 text-emerald-800 hover:bg-pure-white'

            : 'bg-orange-400 text-slate-950 hover:bg-orange-300'

        }`}

      >

        {online ? tr('Go offline') : tr('Go online')}

      </button>

    </div>

  );

}



// Which verticals this driver works. Multi-select; at least one must stay on.
// Saved to the profile so dispatch and the pull feeds respect it server-side.
function ServiceToggles({ services, onToggle, saving }) {
  return (
    <section className="driver-services bg-white p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-bold text-brand-black">{tr('My services')}</h2>
        <span className="text-xs text-brand-grey">{tr('Keep at least one on')}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {SERVICE_OPTIONS.map(({ id, label, subtitle, icon: Icon }) => {
          const on = services.includes(id);
          return (
            <button
              key={id}
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={label}
              disabled={saving}
              onClick={() => onToggle(id)}
              className={`flex min-w-0 cursor-pointer flex-col items-start gap-2 rounded-2xl border p-2 text-start transition-colors sm:p-3 disabled:opacity-60 ${on
                ? 'border-brand-orange bg-brand-peach text-brand-black'
                : 'border-brand-border bg-brand-muted text-brand-grey hover:border-brand-grey'}`}
            >
              <span className="flex w-full items-center justify-between">
                <Icon size={18} className={on ? 'text-brand-orange-deep' : ''} />
                <span className={`grid size-4 place-items-center rounded-full border ${on ? 'border-orange-600 bg-orange-600 text-white' : 'border-brand-grey'}`}>
                  {on && <Check size={12} strokeWidth={3} />}
                </span>
              </span>
              <span className="w-full text-xs font-bold [overflow-wrap:anywhere] sm:text-sm">{label}</span>
              <span className="hidden text-xs text-brand-grey sm:block">{subtitle}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}



function ActiveRidePanel({ ride, here, road, busyCode, onAdvance, onCancel }) {

  const started = ride.driverRideStatus === 'started';

  // Approximate target, for the on-screen distance + ETA readout only. The
  // resolved coords are acceptable here: a roughly-right ETA beats none.

  const navTarget = started

    ? { lat: ride.dropoffLat, lng: ride.dropoffLng }

    : { lat: ride.pickupLat, lng: ride.pickupLng };

  // Turn-by-turn, on the other hand, must go to the coordinates the customer
  // actually picked — never a district or city centroid. Falls back to their
  // address text, and to nothing at all (button hidden) if we have neither.

  const navUrl = googleMapsNavLink(

    started

      ? { ...ride.dropoffExact, address: ride.dropoffAddress }

      : { ...ride.pickupExact, address: ride.pickupAddress }

  );

  const distToTarget = road?.distanceKm ?? (here && navTarget.lat != null ? haversineKm(here, navTarget) : null);

  const eta = road?.durationMin ?? (distToTarget != null ? etaMinutes(distToTarget) : null);

  const next = NEXT[ride.driverRideStatus];

  const wa = whatsappLink(ride.passengerWhatsapp, tr('Hi, I\'m your Smart Mappia driver for {bookingCode}', { bookingCode: ride.bookingCode }));



  return (

    <Card className="driver-panel overflow-hidden border-0">

      <div className="bg-brand-peach px-5 pt-5 pb-4 border-b border-black/5">

        <div className="flex items-start justify-between gap-3 mb-1">

          <div>

            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-brand-orange-deep mb-1">{tr('Active ride')}</p>

            <h2 className="font-extrabold text-lg text-brand-black leading-tight">

              {STATUS_LABELS[ride.driverRideStatus] || ride.driverRideStatus}

            </h2>

          </div>

          <div className="text-end shrink-0">

            <div className="text-[10px] font-bold text-brand-grey uppercase">{tr('Fare')}</div>

            <div className="font-black text-xl text-brand-orange leading-none mt-0.5">{tr('SAR {amount}', { amount: ride.fareAmount })}</div>

          </div>

        </div>

        <RideProgress status={ride.driverRideStatus} />

      </div>



      <div className="p-5 space-y-4">

        <div className="flex items-center gap-3 p-3 rounded-2xl bg-brand-muted/80 border border-brand-border/60">

          <div className="w-11 h-11 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">

            <User className="w-5 h-5" />

          </div>

          <div className="min-w-0 flex-1">

            <div className="text-[10px] font-bold text-brand-grey uppercase">{tr('Passenger')}</div>

            <div className="font-bold text-brand-black truncate">{ride.passengerName}</div>

            <div className="text-[11px] font-mono text-brand-grey">{ride.bookingCode}</div>

          </div>

          {eta != null && (

            <div className="text-end shrink-0 ps-2">

              <div className="inline-flex items-center gap-1 text-brand-orange font-black text-sm">

                <Clock className="w-3.5 h-3.5" />

                {tr('{eta} min', { eta })}

              </div>

              {distToTarget != null && (

                <div className="text-[10px] text-brand-grey font-bold mt-0.5">{tr('{toFixed} km away', { toFixed: distToTarget.toFixed(1) })}</div>

              )}

            </div>

          )}

        </div>



        <div className="space-y-0">

          <div className="flex gap-3">

            <div className="flex flex-col items-center pt-1">

              <span className="w-3.5 h-3.5 rounded-full bg-blue-500 ring-4 ring-blue-500/20 shrink-0" />

              <div className="driver-route-line flex-1 my-1" />

            </div>

            <div className="pb-3 min-w-0 flex-1">

              <div className="text-[10px] font-bold text-brand-grey uppercase mb-0.5">{tr('Pickup · Client')}</div>

              <div className="text-sm font-semibold text-brand-dark leading-snug">{ride.pickupDisplay}</div>

            </div>

          </div>

          <div className="flex gap-3">

            <div className="flex flex-col items-center pt-1">

              <span className="w-3.5 h-3.5 rounded-full bg-brand-dark ring-4 ring-brand-dark/15 shrink-0" />

            </div>

            <div className="min-w-0 flex-1">

              <div className="text-[10px] font-bold text-brand-grey uppercase mb-0.5">{tr('Drop-off')}</div>

              <div className="text-sm font-semibold text-brand-dark leading-snug">{ride.dropoffDisplay}</div>

            </div>

          </div>

        </div>



        <TripKm trip={ride.trip} kind="ride" line />
        {next && (

          <button

            type="button"

            onClick={() => onAdvance(ride.bookingCode, next.status)}

            disabled={busyCode === ride.bookingCode}

            className={btnPrimary + ' w-full !py-3.5 !text-base !rounded-2xl'}

          >

            {busyCode === ride.bookingCode ? (

              <Spinner className="!border-white/40 !border-t-white" />

            ) : (

              <>

                <ChevronRight className="w-5 h-5" />

                {next.label}

              </>

            )}

          </button>

        )}



        <div className="grid grid-cols-2 gap-2.5">

          {wa && (

            <a

              href={wa}

              target="_blank"

              rel="noreferrer"

              className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold

                bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"

            >

              <MessageCircle className="w-4 h-4 shrink-0" />

              {tr('Message')}

            </a>

          )}

          {navUrl && (

            <a

              href={navUrl}

              target="_blank"

              rel="noreferrer"

              className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold

                bg-brand-dark text-white hover:bg-black transition-colors ${!wa ? 'col-span-2' : ''}`}

            >

              <Navigation className="w-4 h-4 shrink-0" />

              Google Maps

            </a>

          )}

        </div>
        {navUrl && <KeepOpenNote />}

        {/* Give up the ride — only before the trip starts. It's re-offered to
            the next-nearest driver (the passenger keeps their booking). */}

        {ride.driverRideStatus !== 'started' && (

          <button

            type="button"

            disabled={busyCode === ride.bookingCode}

            onClick={() => onCancel(ride.bookingCode)}

            className="w-full mt-2.5 text-xs font-bold text-brand-grey hover:text-red-600 py-1.5 cursor-pointer"

          >

            {tr('Can\'t make it? Cancel & pass it on')}

          </button>

        )}

      </div>

    </Card>

  );

}



function RequestCard({ ride, dist, busyCode, onAccept }) {

  return (

    <div className="group p-4 rounded-[20px] bg-brand-peach/70 hover:bg-brand-peach transition-all">

      <div className="flex items-start justify-between gap-2 mb-2">

        <span className="font-mono text-[11px] font-bold text-brand-grey bg-brand-muted px-2 py-0.5 rounded-md">

          {ride.bookingCode}

        </span>

        {dist != null && (

          <span className="inline-flex items-center gap-1 text-xs font-black text-brand-orange shrink-0">

            <Clock className="w-3 h-3" />

            {tr('~{minutes} min', { minutes: etaMinutes(ride.trip?.toPickupKm ?? dist) })}

          </span>

        )}

      </div>

      <div className="space-y-1.5 mb-3">

        <div className="flex gap-2 text-sm text-brand-dark">

          <MapPin className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />

          <span className="line-clamp-2 leading-snug">{ride.pickupDisplay}</span>

        </div>

        <div className="flex gap-2 text-sm text-brand-grey">

          <Flag className="w-4 h-4 text-brand-dark shrink-0 mt-0.5" />

          <span className="line-clamp-1">{ride.dropoffDisplay}</span>

        </div>

      </div>

      <TripKm trip={ride.trip} kind="ride" line className="mb-3" />
      <div className="flex items-center justify-between gap-3 pt-2 border-t border-brand-border/60">

        <span className="font-black text-brand-orange">{tr('SAR {amount}', { amount: ride.fareAmount })}</span>

        <button

          type="button"

          onClick={() => onAccept(ride.bookingCode)}

          disabled={busyCode === ride.bookingCode}

          className={btnPrimary + ' !py-2 !px-5 !rounded-xl !text-sm'}

        >

          {busyCode === ride.bookingCode ? <Spinner className="!border-white/40 !border-t-white" /> : tr('Accept ride')}

        </button>

      </div>

    </div>

  );

}



export default function DriverPage() {

  const { driverApproved, profile, refreshProfile } = useAuth();

  // Remembered, so opening another page or reloading does not put them offline.
  const [online, setOnline] = useState(() => wasOnline(profile?.id));

  // Which verticals this driver works. `null` until the first local edit, so a
  // late-arriving profile is picked up without a seeding effect. Empty is never
  // allowed (kept in sync with profiles.service_types via api.driverServices).
  const [services, setServices] = useState(null);

  const [savingServices, setSavingServices] = useState(false);

  const effectiveServices = services || profile?.serviceTypes || ALL_SERVICES;

  const ridesEnabled = effectiveServices.includes('pick_drop');

  // One rider queue covers both delivery verticals, so the panel shows when
  // EITHER is enabled; the backend filters each pool by the rider's own
  // service_types regardless.
  const foodEnabled = effectiveServices.includes('food') || effectiveServices.includes('shop');

  // A rider carrying an active food/shop delivery must keep sending GPS even
  // when they haven't toggled "online" for ride offers — otherwise the
  // customer's live tracking map has no pin. DriverDispatch reports this up as
  // the current leg's destination ({lat,lng}), or null when idle, so the map
  // below can also frame and follow the rider against where they're heading.
  const [deliveryTarget, setDeliveryTarget] = useState(null);

  const hasActiveDelivery = !!deliveryTarget;

  const [available, setAvailable] = useState([]);
  // Road distance and minutes still to go, from the route drawn on the map.
  const [road, setRoad] = useState(null);

  const [activeRide, setActiveRide] = useState(null);

  const [error, setError] = useState(null);
  const [busyCode, setBusyCode] = useState(null);

  const [lastPayout, setLastPayout] = useState(null);

  const [cash, setCash] = useState(null); // { cashOwed, cashOwedLimit, blocked, warning }

  const [driverMove, setDriverMove] = useState({ speedKmh: null, moving: false, heading: null });

  const prevCoordRef = useRef(null);

  // Visibility for the location ping (previously failed 100% silently — see
  // the tick() effect below): a short streak of failures, or a definitive
  // 401/403 that won't self-heal by just trying again.
  const [pingFailStreak, setPingFailStreak] = useState(0);

  const [pingAuthIssue, setPingAuthIssue] = useState(false);



  // Keep GPS on whenever the rider has live work — an active ride (Pick & Drop)
  // OR an active food delivery — so the customer/passenger map is fed even when
  // they aren't toggled "online" for new offers.
  const tracking = online || hasActiveDelivery || !!activeRide;
  const [locationStatus, setLocationStatus] = useState('idle');
  const [retryKey, setRetryKey] = useState(0);
  const { coords, error: geoError } = useGeolocation({ watch: true, enabled: tracking, retryKey });

  async function enableLocation() {
    setLocationStatus('pending');
    try {
      await getCurrentPositionOnce({ maximumAge: 0 });
      setLocationStatus('ready');
      if (tracking) setRetryKey(key => key + 1);
      else setOnline(true);
    } catch {
      setLocationStatus('failed');
    }
  }

  const coordsRef = useRef(coords);

  coordsRef.current = coords;

  // Phone app: keep sending while Google Maps is open or the phone is locked.
  // Waits for the first position, so only one permission question shows.
  const hasFix = !!coords;
  const backgroundMode = !driverApproved || !tracking ? null
    : hasActiveDelivery || activeRide ? 'job' : 'online';
  useEffect(() => {
    if (!isNativeApp() || (backgroundMode && !hasFix)) return undefined;
    const sync = () => {
      if (document.visibilityState === 'visible') syncDriverTracking(backgroundMode);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [backgroundMode, hasFix]);

  const driverId = profile?.id;
  useEffect(() => {
    if (!online || !driverId) return undefined;
    rememberOnline(driverId);
    const id = setInterval(() => rememberOnline(driverId), 60000);
    return () => clearInterval(id);
  }, [online, driverId]);

  // A locked phone stops sending its location, which looks like going offline.
  // Keep the screen on while working, where the browser allows it.
  useEffect(() => {
    if (!tracking || !navigator.wakeLock) return undefined;
    let lock = null;
    let stopped = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped) next.release(); else lock = next;
      } catch { /* low battery or not allowed */ }
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', hold);
      lock?.release().catch(() => {});
    };
  }, [tracking]);



  useEffect(() => {

    if (!coords) return;

    const now = Date.now();

    const prev = prevCoordRef.current;

    if (prev && (prev.lat !== coords.lat || prev.lng !== coords.lng)) {

      const dt = (now - prev.t) / 1000;

      const derived = movementFrom(prev, coords, dt);

      setDriverMove({

        ...derived,

        // The chip's own readings beat anything derived from two fixes: no
        // lag, no jitter from GPS wander at a standstill. Fall back only when
        // the device does not report them (desktop, or stationary).

        speedKmh: coords.speedKmh ?? derived.speedKmh,

        heading: coords.heading ?? bearingDeg(prev, coords),

      });

    }

    prevCoordRef.current = { lat: coords.lat, lng: coords.lng, t: now };

  }, [coords?.lat, coords?.lng]);



  const loadActive = useCallback(async () => {

    try {

      const { rides } = await api.driverRides();

      const active = (rides || []).map(normRide).find((r) => ACTIVE.includes(r.driverRideStatus));

      setActiveRide(active || null);

    } catch (err) { setError(err.message); }

  }, []);



  const loadAvailable = useCallback(async () => {

    const c = coordsRef.current;

    try {

      const { rides } = await api.driverAvailable(c?.lat, c?.lng);

      setAvailable((rides || []).map(normRide));

    } catch (err) { setError(err.message); }

  }, []);



  const loadCash = useCallback(async () => {

    try { setCash(await api.driverCash()); } catch { /* non-blocking */ }

  }, []);



  useEffect(() => { if (driverApproved) { loadActive(); loadCash(); } }, [driverApproved, loadActive, loadCash]);



  // GPS ping. Deliberately separate from the ride-feed poll below: the
  // customer's map needs frequent fixes to animate smoothly, but the open-ride
  // list changes on human timescales and re-fetching it this often would be
  // three times the requests for no new information (and would eat into the
  // API's general rate limit).
  useEffect(() => {

    if ((!online && !hasActiveDelivery && !activeRide) || !driverApproved) return undefined;

    let stop = false;

    const native = isNativeApp();

    const tick = async (fresh) => {

      // In the background the app sends by itself (driverTracking.js). This
      // page is paused there and would only repeat an old position.
      if (native && document.visibilityState !== 'visible') return;

      const c = fresh || coordsRef.current;

      if (!c) return;

      try {

        await api.driverLocation({
          lat: c.lat,
          lng: c.lng,
          accuracy: c.accuracy,
          // Straight from the device compass when it has one. Sending it lets
          // the customer's car icon face the right way immediately, instead of
          // pointing due north until two fixes have accumulated. Null on
          // desktop and while parked — the backend accepts that.
          heading: c.heading,
          speed_kmh: c.speedKmh,
        });

        if (!stop) { setPingFailStreak(0); setPingAuthIssue(false); }

      } catch (err) {

        // Previously swallowed completely — a driver could move for their
        // whole shift while every ping silently failed (expired session,
        // revoked approval, a transient 500/429) and nothing on screen or
        // in the logs would show it. Surface it instead of hiding it.

        console.error('driver location ping failed:', err.status, err.message);

        if (!stop) setPingFailStreak((n) => n + 1);

        if (err.status === 401 || err.status === 403) {

          if (!stop) setPingAuthIssue(true);

          // The dashboard's "online/approved" view may be running on a stale
          // cached profile — re-sync so it reflects what the backend just
          // enforced (e.g. approval revoked mid-shift) instead of continuing
          // to look normal while every ping is rejected.

          refreshProfile?.();

        }

      }

    };

    tick();

    const id = setInterval(() => tick(), native ? NATIVE_PING_MS : PING_MS);

    // Back from Google Maps: show the customer the new position right away.
    const onReturn = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const fresh = await getCurrentPositionOnce({ maximumAge: 0 });
        if (!stop) tick(fresh);
      } catch { /* the normal ping carries on */ }
    };
    document.addEventListener('visibilitychange', onReturn);

    return () => {
      stop = true;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onReturn);
    };

  }, [online, hasActiveDelivery, driverApproved, activeRide, refreshProfile]);



  // Open-ride feed, kept at its original cadence.
  useEffect(() => {

    if (!online || !driverApproved || !ridesEnabled || activeRide) return undefined;

    let stop = false;

    const tick = () => { if (!stop) loadAvailable(); };

    tick();

    const id = setInterval(tick, AVAILABLE_POLL_MS);

    return () => { stop = true; clearInterval(id); };

  }, [online, driverApproved, ridesEnabled, activeRide, loadAvailable]);



  useBroadcast(

    'drivers-available',

    {

      // Both handlers refetch instead of rendering the broadcast payload.
      // `drivers-available` is joinable by anyone holding the anon key, which
      // ships in the bundle and the APK, so the payload now carries nothing:
      // it used to include both addresses, both coordinate pairs, the fare
      // and the booking code. loadAvailable() goes through the authenticated
      // endpoint, so the same data arrives -- just to drivers only.
      new_request: () => {
        notifyAlert(tr('New ride request nearby'), { icon: 'info' });
        loadAvailable();
      },

      request_taken: () => {
        loadAvailable();
      },

    },

    realtimeEnabled && online && ridesEnabled && driverApproved && !activeRide

  );



  async function toggleService(type) {

    const cur = effectiveServices;

    const next = cur.includes(type) ? cur.filter((t) => t !== type) : [...cur, type];

    if (next.length === 0) { setError(tr('Keep at least one service type enabled.')); return; }

    setServices(next); setError(null); setSavingServices(true);

    try {

      const res = await api.driverServices(next);

      setServices(res.serviceTypes);

      refreshProfile?.(); // fire-and-forget: keep AuthProvider fresh across remounts

    } catch (err) { setServices(cur); setError(err.message); } finally { setSavingServices(false); }

  }



  // Turning Pick & Drop off clears any ride requests already on screen.

  useEffect(() => { if (!ridesEnabled) setAvailable([]); }, [ridesEnabled]);



  async function accept(code) {

    setBusyCode(code); setError(null);

    try {

      await api.driverAccept(code);

      setAvailable((list) => list.filter((x) => x.bookingCode !== code));

      await loadActive();

    } catch (err) { setError(err.message); await loadAvailable(); } finally { setBusyCode(null); }

  }



  async function advance(code, status) {

    setBusyCode(code); setError(null);

    try {

      const res = await api.driverStatus(code, status, coords);

      if (status === 'completed') {

        setLastPayout(res.ledger);

        setActiveRide(null);

        loadAvailable();

        loadCash(); // a cash ride just added to what the driver owes us

      } else {

        await loadActive();

      }

    } catch (err) { setError(err.message); } finally { setBusyCode(null); }

  }

  async function cancelRide(code) {
    if (!await confirmAction({ title: tr('Cancel this ride?'), text: tr('It will be offered to the next nearest driver.'), confirmText: tr('Cancel ride'), cancelText: tr('Keep it'), danger: true })) return;
    setBusyCode(code); setError(null);
    try {
      await api.driverCancelRide(code, undefined);
      setActiveRide(null);
      loadAvailable();
    } catch (err) { setError(err.message); } finally { setBusyCode(null); }
  }



  if (!driverApproved) {

    return (

      <PortalShell title={tr('Driver')} subtitle={profile?.fullName || ''}>

        <div className="max-w-lg mx-auto">

          <DriverVerification />

        </div>

      </PortalShell>

    );

  }



  const here = coords ? { lat: coords.lat, lng: coords.lng } : null;

  // ~36s of sustained failure (3 ticks at 12s) — long enough to ignore a
  // one-off network blip, short enough to warn before a customer notices a
  // frozen dot on their tracking page.
  const pingBroken = pingAuthIssue || pingFailStreak >= 3;



  let markers = [];

  let line = null;

  let routeFrom = null;

  let routeTo = null;

  if (activeRide) {

    markers = [

      here && { ...here, type: 'driver', label: tr('You'), key: 'me', heading: driverMove.heading },

      activeRide.pickupLat != null && {

        lat: activeRide.pickupLat,

        lng: activeRide.pickupLng,

        type: 'passenger',

        label: activeRide.passengerName || tr('Client'),

        key: 'client',

      },

      activeRide.dropoffLat != null && { lat: activeRide.dropoffLat, lng: activeRide.dropoffLng, type: 'dropoff', label: tr('Drop-off'), key: 'd' },

    ].filter(Boolean);

    const next = activeRide.driverRideStatus === 'started'
      ? { lat: activeRide.dropoffLat, lng: activeRide.dropoffLng }
      : { lat: activeRide.pickupLat, lng: activeRide.pickupLng };

    if (here && next.lat != null) {
      line = [here, next];
      routeFrom = here;
      routeTo = next;
    }

  } else {

    markers = [

      here && { ...here, type: 'driver', label: tr('You'), key: 'me', heading: driverMove.heading },

      ...available.filter((r) => r.pickupLat != null).map((r) => ({

        lat: r.pickupLat,

        lng: r.pickupLng,

        type: 'pickup',

        label: r.pickupAddress,

        key: r.bookingCode,

      })),

    ].filter(Boolean);

  }



  // Where this rider is heading right now. Falls through to the delivery leg
  // when there is no ride: a rider on a food/shop job used to get neither a
  // target nor camera follow, so their own map sat still while they drove.
  //
  // Built from the EXACT customer-picked coordinates, plus the address as a
  // fallback for the navigation link. It deliberately does not use
  // pickupLat/dropoffLat: those have been through resolveCoordsFromAddress
  // and may be an airport / district / city centroid, which is acceptable for
  // the map marker and wrong for turn-by-turn.

  const navTarget = activeRide

    ? activeRide.driverRideStatus === 'started'

      ? { ...activeRide.dropoffExact, address: activeRide.dropoffAddress }

      : { ...activeRide.pickupExact, address: activeRide.pickupAddress }

    : deliveryTarget;



  const clientDist = here && activeRide?.pickupLat != null

    ? haversineKm(here, { lat: activeRide.pickupLat, lng: activeRide.pickupLng })

    : null;

  const clientFarAway = clientDist != null && clientDist > 80;



  const mapLegend = [

    here && { glyph: '●', color: '#FF7E21', label: tr('You') },

    activeRide

      ? { glyph: 'C', color: '#2563EB', label: tr('Client') }

      : { glyph: 'P', color: '#FF7E21', label: tr('Requests') },

    activeRide && { glyph: 'D', color: '#1F2937', label: tr('Drop-off') },

  ].filter(Boolean);



  const sortedAvailable = [...available]

    .map((r) => ({ ...r, dist: here ? haversineKm(here, { lat: r.pickupLat, lng: r.pickupLng }) : null }))

    .sort((a, b) => (a.dist == null ? 1 : b.dist == null ? -1 : a.dist - b.dist));



  return (

    <PortalShell

      wide

      title={tr('Driver')}

      subtitle={online ? tr('Online · receiving rides') : tr('Offline')}

      right={

        online && realtimeEnabled ? (

          <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">

            <Radio className="w-3 h-3" />

            {tr('Live')}

          </span>

        ) : null

      }

    >

      <div className="driver-shell -mx-1 px-1 pb-2">

        {error && (

          <div className="mb-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">

            {error}

          </div>

        )}



        {(!tracking || geoError || !coords) && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-border bg-white p-4">
            <p role="status" className="flex-1 min-w-40 text-sm">
              {locationStatus === 'failed'
                ? tr('Turn on device location and allow location access in your app or browser settings, then retry.')
                : !tracking
                  ? tr('You are offline. Go online to see and receive orders.')
                  : tr('Allow location access to find nearby jobs.')}
            </p>
            <button type="button" onClick={enableLocation} disabled={locationStatus === 'pending'}
              className="rounded-full bg-brand-rust px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
              {locationStatus === 'pending' ? tr('Checking...') : locationStatus === 'failed' || geoError
                ? tr('Retry location') : !tracking ? tr('Go online') : locationStatus === 'ready' ? tr('Check location') : tr('Turn on location')}
            </button>
          </div>
        )}

        {(geoError || pingBroken || ((hasActiveDelivery || activeRide) && !coords)) && (online || hasActiveDelivery || activeRide) && (
          <div className="mb-4 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
            <span className="font-bold">
              {pingBroken ? tr('Your live location isn\'t reaching Smart Mappia.') : tr('Location access is needed.')}
            </span>{' '}
            {pingAuthIssue
              ? tr('Your driver approval or session may have changed — please sign out and back in.')
              : pingBroken
                ? tr('Customers may see you stuck on the map until this clears up — check your connection.')
                : hasActiveDelivery || activeRide
                  ? tr('Please allow location / turn on GPS for this site so your customer can track you live on the map.')
                  : tr('Please turn on location so we can match you to nearby jobs.')}
            {geoError ? ` (${geoError})` : ''}
          </div>
        )}

        <Link to="/driver/earnings" className="mb-4 flex items-center justify-between rounded-2xl border border-brand-border bg-white p-3.5 text-sm font-bold text-brand-dark hover:border-brand-orange">
          {tr('My earnings and payments')} <span aria-hidden="true">{isRTL ? '←' : '→'}</span>
        </Link>

        {/* Cash owed to Smart Mappia from cash pick & drop rides. */}
        {cash && cash.cashOwed > 0 && (
          <div className={`mb-4 p-3.5 rounded-2xl border text-sm ${
            cash.blocked
              ? 'bg-red-50 border-red-200 text-red-800'
              : cash.warning
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-brand-warm border-brand-orange/30 text-brand-dark'
          }`}>
            <div className="flex items-center justify-between gap-3">
              <span className="font-bold">{tr('Cash owed to SmartMappia')}</span>
              <span className="font-black tabular-nums">{tr('SAR {amount}', { amount: Number(cash.cashOwed).toFixed(2) })}</span>
            </div>
            <p className="text-xs mt-1 opacity-90">
              {cash.blocked
                ? tr('You\'ve hit your SAR {toFixed} limit — you can\'t accept new cash rides until you settle with SmartMappia.', { toFixed: Number(cash.cashOwedLimit).toFixed(2) })
                : tr('Settle weekly with SmartMappia. Limit SAR {toFixed}.', { toFixed: Number(cash.cashOwedLimit).toFixed(2) })}
            </p>
          </div>
        )}

        {/* Grab-style dispatch: exclusive 30s offers + food deliveries. */}
        <DriverDispatch
          online={online}
          foodEnabled={foodEnabled}
          driverId={profile?.id}
          coords={coords}
          onRideAccepted={loadActive}
          onActiveDeliveryChange={setDeliveryTarget}
        />



        {lastPayout && !activeRide && (

          <div className="mb-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">

            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">

              <Check className="w-5 h-5" />

            </div>

            <div>

              <div className="font-black text-emerald-800">{tr('Trip completed')}</div>

              <div className="text-sm text-emerald-700">

                {tr('Payout')} <b>{tr('SAR {amount}', { amount: lastPayout.driverNet })}</b> · {tr(lastPayout.payoutStatus)}

              </div>

            </div>

          </div>

        )}



        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:gap-5">

          <div className="driver-map-frame col-start-1 row-start-1 min-w-0 overflow-hidden rounded-3xl bg-white lg:sticky lg:top-20 lg:row-span-2">
            <OnlineToggle
              online={online}
              coords={coords}
              driverMove={driverMove}
              onToggle={() => { if (online) forgetOnline(); setOnline(!online); }}
            />

            <div className="relative">
              <RoutedRideMap

                markers={markers}

                from={routeFrom}

                to={routeTo}

                fallbackLine={line}

                onRoad={setRoad}

                legend={mapLegend}

                height="clamp(250px, 42svh, 420px)"

                className="!rounded-none !border-0 !shadow-none lg:!h-[clamp(420px,64svh,720px)]"

                follow={(!!activeRide || hasActiveDelivery) && !!here}

                followTarget={navTarget}

              />



              {clientFarAway && activeRide && (

                <div className="absolute top-3 start-3 end-3 z-[400] pointer-events-none">

                  <div className="bg-amber-50/95 backdrop-blur-sm border border-amber-200 text-amber-900 text-xs font-medium px-3 py-2 rounded-xl shadow-sm">

                    {tr('Client pickup is in Riyadh ({toFixed} km away). Map shows your area — use Google Maps to navigate.', { toFixed: clientDist.toFixed(0) })}

                  </div>

                </div>

              )}



              {activeRide && activeRide.driverRideStatus !== 'started' && !clientFarAway && clientDist != null && (

                <div className="absolute top-3 end-3 z-[400] pointer-events-none">

                  <div className="bg-white/95 backdrop-blur-sm border border-brand-border px-3 py-2 rounded-xl shadow-lg text-end">

                    <div className="text-[10px] font-bold text-brand-grey uppercase">{tr('To client')}</div>

                    <div className="font-black text-brand-black">{tr('{toFixed} km · ~{clientDist} min', { toFixed: (road?.distanceKm ?? clientDist).toFixed(1), clientDist: road?.durationMin ?? etaMinutes(clientDist) })}</div>

                  </div>

                </div>

              )}

            </div>



          </div>
          <div className="min-w-0 lg:col-start-2 lg:row-start-1">
            <ServiceToggles

              services={effectiveServices}

              onToggle={toggleService}

              saving={savingServices}

            />

          </div>


          <div className="row-start-2 min-w-0 space-y-4 lg:col-start-2">

            {activeRide ? (

              <ActiveRidePanel

                ride={activeRide}

                here={here}

                road={road}

                busyCode={busyCode}

                onAdvance={advance}

                onCancel={cancelRide}

              />

            ) : (

              <Card className="driver-panel border-0 overflow-hidden">

                <div className="px-5 py-4 bg-white border-b border-brand-border/60">

                  <div className="flex items-center justify-between gap-2">

                    <div>

                      <h2 className="font-black text-lg text-brand-black">{tr('Nearby requests')}</h2>

                      <p className="text-xs text-brand-grey mt-0.5">

                        {!ridesEnabled

                          ? tr('Pick & Drop is turned off')

                          : online

                            ? tr('Sorted by distance from you')

                            : tr('Go online to start receiving rides')}

                      </p>

                    </div>

                    <Badge tone={online ? 'green' : 'grey'}>{sortedAvailable.length}</Badge>

                  </div>

                </div>



                <div className="p-4 space-y-3 max-h-[520px] overflow-y-auto">

                  {!ridesEnabled && (

                    <div className="text-center py-5 px-4">

                      <div className="w-12 h-12 rounded-2xl bg-brand-peach mx-auto mb-3 flex items-center justify-center">

                        <Navigation className="w-7 h-7 text-brand-grey" />

                      </div>

                      <p className="font-bold text-brand-dark">{tr('Pick & Drop is off')}</p>

                      <p className="text-sm text-brand-grey mt-1">{tr('Enable it under My services to receive ride requests.')}</p>

                    </div>

                  )}

                  {ridesEnabled && !online && (

                    <div className="text-center py-5 px-4">

                      <div className="w-12 h-12 rounded-2xl bg-brand-peach mx-auto mb-3 flex items-center justify-center">

                        <Power className="w-7 h-7 text-brand-orange-deep" />

                      </div>

                      <p className="font-bold text-brand-dark">{tr('You\'re offline')}</p>

                      <p className="text-sm text-brand-grey mt-1">{tr('Select Go online above the map to receive rides.')}</p>

                    </div>

                  )}

                  {ridesEnabled && online && sortedAvailable.length === 0 && (

                    <div className="text-center py-5 px-4">

                      <Spinner className="!w-7 !h-7 mx-auto mb-3" />

                      <p className="font-bold text-brand-dark">{tr('Waiting for requests')}</p>

                      <p className="text-sm text-brand-grey mt-1">{tr('New rides appear here in real time.')}</p>

                    </div>

                  )}

                  {ridesEnabled && online && sortedAvailable.map((r) => (

                    <RequestCard

                      key={r.bookingCode}

                      ride={r}

                      dist={r.dist}

                      busyCode={busyCode}

                      onAccept={accept}

                    />

                  ))}

                </div>

              </Card>

            )}

          </div>

        </div>

      </div>

    </PortalShell>

  );

}
