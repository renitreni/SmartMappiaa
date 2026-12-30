// Remembers that a driver is online, on this device only. The time is renewed
// while they work and runs out by itself, so opening the app the next morning
// starts offline.
const KEY = 'sm_driver_online';
const KEEP_MS = 2 * 60 * 60 * 1000;

export function wasOnline(driverId, now = Date.now()) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    return !!driverId && saved?.id === driverId && now - saved.at < KEEP_MS;
  } catch {
    return false;
  }
}

export function rememberOnline(driverId, now = Date.now()) {
  try { localStorage.setItem(KEY, JSON.stringify({ id: driverId, at: now })); } catch { /* private mode */ }
}

export function forgetOnline() {
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
}
