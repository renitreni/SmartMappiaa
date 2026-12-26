// ---------------------------------------------------------------------
// Android / native app view helper.
//
// In a packaged Capacitor Android/iOS build, isMobileAppView() is always true.
// In a regular browser, users/developers can preview the Android app UI via
// ?view=android (or ?view=app) or the UI toggle, and exit via ?view=web.
//
// NOTE: Native device plugins (like @capacitor/geolocation in geo.js) MUST
// keep checking Capacitor.isNativePlatform() directly — never this helper.
// ---------------------------------------------------------------------
import { Capacitor } from '@capacitor/core';

const PREVIEW_KEY = 'sm_android_preview';

function syncFromQuery() {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const view = (params.get('view') || '').toLowerCase();
    if (view === 'android' || view === 'app' || view === 'mobile') {
      sessionStorage.setItem(PREVIEW_KEY, '1');
    } else if (view === 'web' || view === 'desktop') {
      sessionStorage.removeItem(PREVIEW_KEY);
    }
  } catch {
    /* ignore storage errors */
  }
}

syncFromQuery();

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

export function isAndroidPreview() {
  if (isNativeApp() || typeof window === 'undefined') return false;
  syncFromQuery();
  try {
    return sessionStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
}

export function isMobileAppView() {
  return isNativeApp() || isAndroidPreview();
}

export function setAndroidPreview(enabled) {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) sessionStorage.setItem(PREVIEW_KEY, '1');
    else sessionStorage.removeItem(PREVIEW_KEY);
  } catch {
    /* ignore */
  }
  const url = new URL(window.location.href);
  url.searchParams.delete('view');
  window.location.assign(url.toString());
}

// Bottom offset for a page's own fixed bar, so it sits on top of
// MobileBottomNav (4rem tall, hidden from md up except in Android view).
export function aboveBottomNav() {
  const offset = 'bottom-[calc(4rem+env(safe-area-inset-bottom,0px))]';
  return isAndroidPreview() ? offset : `${offset} md:bottom-0`;
}
