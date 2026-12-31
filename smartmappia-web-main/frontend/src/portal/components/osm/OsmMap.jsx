// ---------------------------------------------------------------------
// Zero-key OpenStreetMap renderer behind RideMap, drawn with Leaflet.
// Used when no Google/Mapbox key is set (the Android and iOS builds) and
// when the keyed map fails to load. Leaflet needs neither a token nor
// WebGL, so it also works on older phones.
// ---------------------------------------------------------------------
import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RIYADH_CENTER } from '../../lib/constants';
import { pathMetrics, pointAlongPath, projectOnPath } from '../../lib/geo';
import { buildPinEl, pinSignature, refreshPinEl, updateDriverHeading } from '../map/pinHtml';
import { tr } from '../../../lib/i18n.js';

const DEFAULT_TWEEN_MS = 4000;
const SNAP_TOLERANCE_M = 70;

const isPoint = (p) => p?.lat != null && p?.lng != null
  && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))
  && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
const toLatLng = (p) => [Number(p.lat), Number(p.lng)];

export default function OsmMap({
  markers = [],
  line = null,
  follow = false,
  followTarget = null,
  interactive = false,
  onIdle = null,
  onPick = null,
  initialCenter = null,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerStoreRef = useRef(new Map());
  const driverPosRef = useRef(null);
  const lastFixAtRef = useRef(null);
  const rafRef = useRef(null);
  const viewportRef = useRef('');
  const onIdleRef = useRef(onIdle);
  const onPickRef = useRef(onPick);
  const [tilesFailed, setTilesFailed] = useState(false);

  useEffect(() => {
    onIdleRef.current = onIdle;
    onPickRef.current = onPick;
  }, [onIdle, onPick]);

  const valid = markers.filter(isPoint);
  const path = (line || []).filter(isPoint);
  const driver = valid.find((m) => m.type === 'driver') || null;
  const lineSig = path.length >= 2 ? JSON.stringify(path.map(toLatLng)) : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const metrics = useMemo(() => (path.length >= 2 ? pathMetrics(path) : null), [lineSig]);

  useEffect(() => {
    const store = markerStoreRef.current;
    const seed = isPoint(initialCenter) ? initialCenter : null;
    const map = L.map(containerRef.current, {
      scrollWheelZoom: interactive,
      zoomControl: false,
      worldCopyJump: true,
    }).setView(toLatLng(seed || valid[0] || RIYADH_CENTER), seed ? 16 : 12);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.attributionControl.setPrefix(false);
    mapRef.current = map;

    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      maxZoom: 19,
      updateWhenIdle: true,
      // The tile server turns away requests that do not say where they are from.
      referrerPolicy: 'strict-origin-when-cross-origin',
    });
    tiles.on('tileerror', () => setTilesFailed(true));
    tiles.on('tileload', () => setTilesFailed(false));
    tiles.addTo(map);

    const report = () => {
      const { lat, lng } = map.getCenter().wrap();
      onIdleRef.current?.({ lat, lng });
    };
    if (interactive) {
      map.on('moveend', report);
      report();
    }
    map.on('click', ({ latlng }) => {
      const { lat, lng } = latlng.wrap();
      onPickRef.current?.({ lat, lng });
    });

    // The map often opens inside a sheet or a tab that is still growing.
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      tiles.off('tileerror').off('tileload');
      map.remove();
      store.clear();
      mapRef.current = null;
      driverPosRef.current = null;
      lastFixAtRef.current = null;
      viewportRef.current = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pins: update in place so a moving rider never flickers.
  useEffect(() => {
    const map = mapRef.current;
    const store = markerStoreRef.current;
    if (!map) return;
    const wanted = new Set();
    valid.forEach((marker, index) => {
      const id = marker.key || `${marker.type}-${index}`;
      wanted.add(id);
      const signature = pinSignature(marker);
      const existing = store.get(id);
      if (existing) {
        if (existing.signature !== signature) {
          refreshPinEl(existing.el, marker);
          existing.signature = signature;
        }
        if (existing.isDriver) updateDriverHeading(existing.el, marker.heading);
        else existing.marker.setLatLng(toLatLng(marker));
        return;
      }
      const { el, size, isDriver } = buildPinEl(marker);
      const icon = L.divIcon({
        html: el,
        className: 'sm-leaflet-pin',
        iconSize: [size, size],
        iconAnchor: [size / 2, isDriver ? size / 2 : size + 8],
      });
      const pin = L.marker(toLatLng(marker), { icon, title: marker.label || '', alt: marker.label || tr('Location') }).addTo(map);
      if (marker.label) pin.bindTooltip(marker.label, { direction: 'top', offset: [0, -size] });
      if (isDriver) driverPosRef.current = { lat: Number(marker.lat), lng: Number(marker.lng) };
      store.set(id, { marker: pin, el, isDriver, signature });
    });
    for (const [id, entry] of store) {
      if (wanted.has(id)) continue;
      entry.marker.remove();
      if (entry.isDriver) driverPosRef.current = null;
      store.delete(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers]);

  // Route: white casing under the orange line, as on the keyed maps.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || path.length < 2) return undefined;
    const points = path.map(toLatLng);
    const group = L.layerGroup([
      L.polyline(points, { color: '#FFFFFF', weight: 8, opacity: 0.85, interactive: false }),
      L.polyline(points, { color: '#FF7E21', weight: 4, opacity: 0.95, interactive: false }),
    ]).addTo(map);
    return () => group.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineSig]);

  // Camera: fit once per set of places. While following, that means the first
  // rider fix; afterwards only pan, so the customer's own zoom is kept.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || interactive) return;
    const following = follow && driver;
    const points = (following ? [driver, followTarget] : [...valid, ...path]).filter(isPoint);
    if (!points.length) return;
    // A chosen address matters more than the places around it.
    const chosen = !following && valid.find((p) => p.type === 'home');
    if (chosen) {
      const spot = `home:${chosen.lat},${chosen.lng}`;
      if (viewportRef.current !== spot) map.setView(toLatLng(chosen), 16, { animate: false });
      viewportRef.current = spot;
      return;
    }
    const signature = following
      ? `follow:${followTarget?.lat},${followTarget?.lng}`
      : points.map((p) => `${p.lat},${p.lng}`).join('|');
    if (viewportRef.current !== signature) {
      viewportRef.current = signature;
      map.fitBounds(points.map(toLatLng), { padding: [42, 48], maxZoom: 16, animate: false });
    } else if (following) {
      map.panTo(toLatLng(driver), { animate: true, duration: 0.8 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers, lineSig, follow, followTarget?.lat, followTarget?.lng, interactive]);

  // Glide the rider between GPS fixes, along the road when both are near it.
  useEffect(() => {
    if (!driver) return undefined;
    const entry = [...markerStoreRef.current.values()].find((item) => item.isDriver);
    if (!entry) return undefined;

    const to = { lat: Number(driver.lat), lng: Number(driver.lng) };
    const from = driverPosRef.current || to;
    const jump = Math.abs(to.lat - from.lat) + Math.abs(to.lng - from.lng);
    const start = performance.now();
    const gap = lastFixAtRef.current ? start - lastFixAtRef.current : DEFAULT_TWEEN_MS;
    lastFixAtRef.current = start;
    if (jump === 0 || jump > 0.5) {
      entry.marker.setLatLng(toLatLng(to));
      driverPosRef.current = to;
      return undefined;
    }

    let snap = null;
    if (metrics) {
      const a = projectOnPath(metrics, from);
      const b = projectOnPath(metrics, to);
      if (a && b && a.offsetM <= SNAP_TOLERANCE_M && b.offsetM <= SNAP_TOLERANCE_M) {
        snap = { fromD: a.distAlong, toD: b.distAlong };
      }
    }
    const duration = Math.min(9000, Math.max(1000, gap));
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) * (1 - t);
      let pos;
      if (t >= 1) {
        pos = to; // always finish on the real GPS fix
      } else if (snap) {
        pos = pointAlongPath(metrics, snap.fromD + (snap.toD - snap.fromD) * eased);
        if (pos.heading != null && Math.abs(snap.toD - snap.fromD) > 3) updateDriverHeading(entry.el, pos.heading);
      } else {
        pos = { lat: from.lat + (to.lat - from.lat) * eased, lng: from.lng + (to.lng - from.lng) * eased };
      }
      entry.marker.setLatLng(toLatLng(pos));
      driverPosRef.current = { lat: pos.lat, lng: pos.lng };
      if (t < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driver?.lat, driver?.lng, lineSig]);

  return (
    <div className="relative isolate w-full h-full">
      <div ref={containerRef} className="sm-leaflet w-full h-full" aria-label={tr('Location map')} />
      {tilesFailed && (
        <p role="status" className="absolute bottom-6 start-2 z-[1001] rounded-lg bg-white px-2 py-1 text-xs font-bold text-brand-dark">
          {tr('Map pictures are not loading. Check your connection.')}
        </p>
      )}
    </div>
  );
}
