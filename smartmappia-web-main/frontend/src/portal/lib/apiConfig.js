// Canonical production API origin. VITE_API_BASE may override this for a
// staging build; production must never fall back to the device's localhost.
export const PRODUCTION_API_BASE = 'https://www.smartmappia.com';

export function resolveApiBase({ dev = import.meta.env.DEV, configured = import.meta.env.VITE_API_BASE } = {}) {
  if (dev) return '';
  // A single-origin Docker/Nginx deployment serves the API under /api.
  if (configured === '/') return '';
  return String(configured || PRODUCTION_API_BASE).replace(/\/$/, '');
}

// Uploaded photos are stored as paths on the API server. Inside the Android and
// iOS apps the page itself is not served from there, so point them at the API.
// Walks the freshly parsed JSON in place; the web app needs no change (base '').
export function resolvePublicFiles(value, base) {
  if (!base) return value;
  if (typeof value === 'string') {
    return value.startsWith('/api/files/public/') ? base + value : value;
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = resolvePublicFiles(value[key], base);
  }
  return value;
}
