const VALID_PROVIDERS = new Set(['google', 'mapbox', 'osm']);

export function resolveMapConfiguration(env = {}) {
  const rawProvider = String(env.VITE_MAP_PROVIDER || 'google').trim().toLowerCase();

  if (!VALID_PROVIDERS.has(rawProvider)) {
    return {
      provider: null,
      error: `VITE_MAP_PROVIDER must be "google", "mapbox" or "osm" (received "${rawProvider}").`,
    };
  }

  if (rawProvider === 'osm') return { provider: rawProvider, error: null };

  if (rawProvider === 'google') {
    const missing = [];
    if (!env.VITE_GOOGLE_MAPS_BROWSER_KEY) missing.push('VITE_GOOGLE_MAPS_BROWSER_KEY');
    if (!env.VITE_GOOGLE_MAP_ID) missing.push('VITE_GOOGLE_MAP_ID');
    return {
      provider: rawProvider,
      error: missing.length ? `Google Maps is missing ${missing.join(' and ')}.` : null,
    };
  }

  const mapboxToken = String(env.VITE_MAPBOX_ACCESS_TOKEN || '').trim();
  if (!mapboxToken) {
    return { provider: rawProvider, error: 'Mapbox is missing VITE_MAPBOX_ACCESS_TOKEN.' };
  }
  if (!mapboxToken.startsWith('pk.')) {
    return {
      provider: rawProvider,
      error: 'VITE_MAPBOX_ACCESS_TOKEN must be a public Mapbox token beginning with "pk.".',
    };
  }
  return { provider: rawProvider, error: null };
}

export function browserMapConfiguration(env = {}) {
  const selected = resolveMapConfiguration(env);
  if (selected.error && selected.provider && !env.VITE_GOOGLE_MAPS_BROWSER_KEY && !env.VITE_MAPBOX_ACCESS_TOKEN) {
    return { provider: 'osm', error: null };
  }
  return selected;
}

// Allow a copied GPS pair even when autocomplete or map tiles are unavailable.
export function parseCoordinatePair(value) {
  const match = /^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/.exec(value.trim());
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export const mapConfiguration = browserMapConfiguration(import.meta.env || {});
