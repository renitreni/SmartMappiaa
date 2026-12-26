// ---------------------------------------------------------------------
// Zero-key OpenStreetMap fallback renderer behind RideMap.
// Uses mapbox-gl with standard OSM raster tiles (no Mapbox token needed)
// so booking, location picking, and live driver tracking work out of the
// box even when Google Maps / Mapbox keys are not configured.
// ---------------------------------------------------------------------
import { useEffect, useMemo, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MANILA_CENTER } from '../../lib/constants';
import { haversineKm, pathMetrics, pointAlongPath, projectOnPath } from '../../lib/geo';
import { buildPinEl, pinSignature, refreshPinEl, updateDriverHeading } from '../map/pinHtml';

const EMPTY_FC = { type: 'FeatureCollection', features: [] };
const DEFAULT_TWEEN_MS = 4000;
const SNAP_TOLERANCE_M = 70;

const OSM_STYLE = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

function addRouteLayers(map) {
  if (map.getSource('sm-route')) return;
  map.addSource('sm-route', { type: 'geojson', data: EMPTY_FC });
  map.addLayer({
    id: 'sm-route-casing',
    type: 'line',
    source: 'sm-route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#FFFFFF', 'line-width': 8, 'line-opacity': 0.85 },
  });
  map.addLayer({
    id: 'sm-route-line',
    type: 'line',
    source: 'sm-route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#FF7E21',
      'line-width': 4,
      'line-opacity': 0.95,
      'line-dasharray': [2.5, 2],
    },
  });
}

export default function OsmMap({
  markers = [],
  line = null,
  follow = false,
  followTarget = null,
  interactive = false,
  onIdle = null,
  initialCenter = null,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const readyRef = useRef(false);
  const markerStoreRef = useRef(new Map());
  const driverPosRef = useRef(null);
  const lastFixAtRef = useRef(null);
  const rafRef = useRef(null);
  const didFollowFitRef = useRef(false);
  const onIdleRef = useRef(onIdle);

  useEffect(() => {
    onIdleRef.current = onIdle;
  }, [onIdle]);

  const valid = markers.filter((m) => m && m.lat != null && m.lng != null);
  const driver = valid.find((m) => m.type === 'driver') || null;
  const lineSig =
    line && line.length >= 2 ? JSON.stringify(line.map((p) => [p.lat, p.lng])) : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const metrics = useMemo(() => (line && line.length >= 2 ? pathMetrics(line) : null), [lineSig]);

  useEffect(() => {
    let cancelled = false;
    const store = markerStoreRef.current;

    const first = initialCenter || valid[0] || MANILA_CENTER;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: OSM_STYLE,
      center: [first.lng, first.lat],
      zoom: initialCenter ? 15 : 12,
      attributionControl: false,
    });
    map.addControl(new mapboxgl.AttributionControl({ compact: true }));
    map.addControl(new mapboxgl.NavigationControl({ showZoom: true, showCompass: true }), 'top-right');
    mapRef.current = map;

    const onLoad = () => {
      if (cancelled) return;
      addRouteLayers(map);
      readyRef.current = true;
      syncRoute(map, line);
      syncMarkers(map, store, valid, driverPosRef);
      if (interactive) {
        const c = map.getCenter();
        onIdleRef.current?.({ lat: c.lat, lng: c.lng });
      }
    };

    map.on('load', onLoad);
    const handleMoveEnd = () => {
      if (!interactive) return;
      const c = map.getCenter();
      onIdleRef.current?.({ lat: c.lat, lng: c.lng });
    };
    map.on('moveend', handleMoveEnd);

    return () => {
      cancelled = true;
      readyRef.current = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      store.clear();
      driverPosRef.current = null;
      lastFixAtRef.current = null;
      mapRef.current = null;
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!readyRef.current || !map) return;
    syncMarkers(map, markerStoreRef.current, valid, driverPosRef);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!readyRef.current || !map) return;
    syncRoute(map, line);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineSig]);

  useEffect(() => {
    if (!readyRef.current || !driver) return undefined;
    let entry = null;
    for (const candidate of markerStoreRef.current.values()) {
      if (candidate.isDriver) {
        entry = candidate;
        break;
      }
    }
    if (!entry) return undefined;

    const from = driverPosRef.current || { lat: driver.lat, lng: driver.lng };
    const to = { lat: driver.lat, lng: driver.lng };
    const jump = Math.abs(to.lat - from.lat) + Math.abs(to.lng - from.lng);
    if (jump === 0 || jump > 0.5) {
      entry.marker.setLngLat([to.lng, to.lat]);
      driverPosRef.current = to;
      lastFixAtRef.current = performance.now();
      return undefined;
    }

    const start = performance.now();
    const gap = lastFixAtRef.current ? start - lastFixAtRef.current : DEFAULT_TWEEN_MS;
    const duration = Math.min(9000, Math.max(1000, gap));
    lastFixAtRef.current = start;

    let snap = null;
    if (metrics) {
      const fProj = projectOnPath(metrics, from);
      const tProj = projectOnPath(metrics, to);
      if (fProj && tProj && fProj.offsetM <= SNAP_TOLERANCE_M && tProj.offsetM <= SNAP_TOLERANCE_M) {
        snap = { fromD: fProj.distAlong, toD: tProj.distAlong };
      }
    }

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) * (1 - t);
      let pos;
      if (snap) {
        const d = snap.fromD + (snap.toD - snap.fromD) * eased;
        pos = pointAlongPath(metrics, d);
        if (pos.heading != null && Math.abs(snap.toD - snap.fromD) > 3) {
          updateDriverHeading(entry.el, pos.heading);
        }
      } else {
        pos = {
          lat: from.lat + (to.lat - from.lat) * eased,
          lng: from.lng + (to.lng - from.lng) * eased,
        };
      }
      entry.marker.setLngLat([pos.lng, pos.lat]);
      driverPosRef.current = { lat: pos.lat, lng: pos.lng };
      if (t < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driver?.lat, driver?.lng, lineSig]);

  const pointsSig = JSON.stringify(valid.map((p) => [p.lat, p.lng]));
  useEffect(() => {
    const map = mapRef.current;
    if (!readyRef.current || !map || interactive || (follow && driver) || valid.length === 0) return;
    if (valid.length === 1) {
      map.easeTo({ center: [valid[0].lng, valid[0].lat], zoom: 14 });
      return;
    }
    const bounds = valid.reduce(
      (b, p) => b.extend([p.lng, p.lat]),
      new mapboxgl.LngLatBounds([valid[0].lng, valid[0].lat], [valid[0].lng, valid[0].lat])
    );
    map.fitBounds(bounds, { padding: 48, maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsSig, follow, !!driver, interactive]);

  useEffect(() => {
    if (!follow) didFollowFitRef.current = false;
  }, [follow]);

  useEffect(() => {
    const map = mapRef.current;
    if (!readyRef.current || !map || !follow || !driver || interactive) return;
    const hasTarget = followTarget && followTarget.lat != null && followTarget.lng != null;
    if (hasTarget) {
      const dist = haversineKm(driver, followTarget);
      if (dist != null && dist > 80) {
        map.easeTo({ center: [driver.lng, driver.lat], zoom: 14, duration: 1200 });
        return;
      }
    }
    if (!didFollowFitRef.current) {
      didFollowFitRef.current = true;
      if (hasTarget) {
        const bounds = new mapboxgl.LngLatBounds(
          [driver.lng, driver.lat],
          [driver.lng, driver.lat]
        ).extend([followTarget.lng, followTarget.lat]);
        map.fitBounds(bounds, { padding: 72, maxZoom: 15 });
      } else {
        map.easeTo({ center: [driver.lng, driver.lat], zoom: Math.max(map.getZoom(), 14) });
      }
      return;
    }
    map.easeTo({ center: [driver.lng, driver.lat], zoom: map.getZoom(), duration: 1200 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, driver?.lat, driver?.lng, followTarget?.lat, followTarget?.lng, interactive]);

  return (
    <div
      ref={containerRef}
      className="sm-ride-map"
      style={{ height: '100%', width: '100%', background: 'var(--color-brand-surface)' }}
    />
  );
}

function syncRoute(map, line) {
  const source = map.getSource('sm-route');
  if (!source) return;
  source.setData(
    line && line.length >= 2
      ? {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: line.map((p) => [p.lng, p.lat]),
          },
        }
      : EMPTY_FC
  );
}

function syncMarkers(map, store, valid, driverPosRef) {
  const seen = new Set();
  valid.forEach((markerData, index) => {
    const id = String(markerData.key ?? `${markerData.type || 'pin'}:${index}`);
    seen.add(id);
    const sig = pinSignature(markerData);
    let entry = store.get(id);

    if (!entry) {
      const { el, size, isDriver } = buildPinEl(markerData);
      if (isDriver) el.style.zIndex = '1000';
      const marker = new mapboxgl.Marker({ element: el, anchor: 'bottom', offset: [0, 2] })
        .setLngLat([markerData.lng, markerData.lat])
        .addTo(map);
      entry = { marker, el, sig, isDriver, label: null };
      if (!isDriver && markerData.label) {
        const span = document.createElement('span');
        span.className = 'sm-map-popup-label';
        span.textContent = markerData.label;
        marker.setPopup(
          new mapboxgl.Popup({ offset: size + 4, closeButton: false }).setDOMContent(span)
        );
        entry.label = markerData.label;
      }
      store.set(id, entry);
      if (isDriver) driverPosRef.current = { lat: markerData.lat, lng: markerData.lng };
      return;
    }

    if (entry.sig !== sig) {
      refreshPinEl(entry.el, markerData);
      entry.sig = sig;
    }
    if (entry.isDriver) {
      updateDriverHeading(entry.el, markerData.heading);
    } else {
      entry.marker.setLngLat([markerData.lng, markerData.lat]);
    }
  });

  for (const [id, entry] of store) {
    if (!seen.has(id)) {
      entry.marker.remove();
      store.delete(id);
    }
  }
}
