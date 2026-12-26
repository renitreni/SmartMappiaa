// ---------------------------------------------------------------------
// Light / dark / system appearance.
//
// The palette itself lives in index.css under `html.dark`; this only decides
// whether that class is present. The inline script in index.html applies the
// same rule before first paint so a dark page never flashes white. Keep the
// key and the two background colours in step with it.
// ---------------------------------------------------------------------
import { useSyncExternalStore } from 'react';

const KEY = 'sm_theme';
const PREFS = ['light', 'dark', 'system'];
const CHROME = { light: '#ffffff', dark: '#0f1218' };

const listeners = new Set();
const media = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-color-scheme: dark)')
  : null;

function readPref() {
  try {
    const saved = localStorage.getItem(KEY);
    return PREFS.includes(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

let pref = readPref();

const resolved = () => (pref === 'system' ? (media?.matches ? 'dark' : 'light') : pref);

function apply() {
  const theme = resolved();
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', CHROME[theme]);
  listeners.forEach((notify) => notify());
}

export function setThemePref(next) {
  pref = PREFS.includes(next) ? next : 'system';
  try {
    localStorage.setItem(KEY, pref);
  } catch {
    /* private mode: the choice lasts for this visit only */
  }
  apply();
}

function subscribe(notify) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export function installTheme() {
  apply();
  media?.addEventListener?.('change', apply);
  // Follow a change made in another tab.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    pref = readPref();
    apply();
  });
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, resolved);
  const currentPref = useSyncExternalStore(subscribe, () => pref);
  return { theme, pref: currentPref, isDark: theme === 'dark', setPref: setThemePref };
}
