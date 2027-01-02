// ---------------------------------------------------------------------
// Driver location while the phone app is in the background (Google Maps
// open, phone locked). Android and iPhone apps only: a website is paused by
// the phone as soon as another app is opened, and nothing here changes that.
//
// Two modes:
//   'job'     carrying an order or ride. The phone itself posts the position,
//             so it goes on even if the driver swipes the app away.
//   'online'  waiting for work. Posts from the running app, so closing the
//             app still ends it. Otherwise a driver who closed the app would
//             keep being offered orders they never see.
// ---------------------------------------------------------------------
import { CapacitorHttp } from '@capacitor/core';
import { resolveApiBase } from './apiConfig.js';
import { getSessionToken } from './sessionStore.js';
import { isNativeApp } from './platformView.js';
import { tr } from '../../lib/i18n.js';

export const SEND_EVERY_MS = 8000;

export function createDriverTracking({ loadPlugin, getToken, endpoint, post, now = Date.now }) {
  let wanted = null;
  // undefined = unknown: an earlier run of the app may have left it on.
  let running;
  let queue = Promise.resolve();

  async function apply() {
    const token = getToken();
    const mode = token ? wanted : null;
    if (running === null && !mode) return;
    if (running && running.mode === mode && running.token === token) return;

    const { BackgroundGeolocation } = await loadPlugin();
    await BackgroundGeolocation.stop().catch(() => {});
    running = null;
    if (!mode) return;

    const current = { mode, token };
    running = current;
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    let sentAt = null;
    const onPosition = (position, error) => {
      if (running !== current) return;
      if (error) {
        // Location switched off or not allowed. The next sync tries again.
        console.error('background location:', error.code || '', error.message);
        running = undefined;
        return;
      }
      if (mode !== 'online' || !position) return;
      if (sentAt != null && now() - sentAt < SEND_EVERY_MS) return;
      sentAt = now();
      // Not fetch(): Android slows down a hidden page's own requests.
      Promise.resolve(post({ url: endpoint(), headers, data: position })).catch(() => {});
    };
    try {
      await BackgroundGeolocation.start(
        {
          backgroundTitle: tr('Sharing your location'),
          backgroundMessage: tr('So customers can follow their order. Stops when you finish and go offline.'),
          requestPermissions: true,
          stale: false,
          // Parked at a restaurant must still count as online.
          distanceFilter: 0,
          minIntervalMs: SEND_EVERY_MS,
          ...(mode === 'job' ? { url: endpoint(), headers } : {}),
        },
        onPosition
      );
    } catch (error) {
      onPosition(null, error);
    }
  }

  function sync(mode) {
    wanted = mode;
    queue = queue.then(apply).catch((error) => {
      console.error('background location:', error?.message);
    });
    return queue;
  }

  // Signing out or switching account stops it. Still logged in: leave it, also
  // when it was started before the app was closed and opened again.
  function checkLogin() {
    const token = getToken();
    if (token && (!running || running.token === token)) return queue;
    return sync(null);
  }

  return { sync, checkLogin };
}

let tracking = null;

function phoneTracking() {
  tracking ||= createDriverTracking({
    loadPlugin: () => import('@capgo/background-geolocation'),
    getToken: getSessionToken,
    endpoint: () => `${resolveApiBase()}/api/driver/location/native`,
    post: (options) => CapacitorHttp.post(options),
  });
  return tracking;
}

// Both do nothing on the website.
export function syncDriverTracking(mode) {
  if (isNativeApp()) phoneTracking().sync(mode);
}
export function checkDriverTrackingLogin() {
  if (isNativeApp()) phoneTracking().checkLogin();
}
