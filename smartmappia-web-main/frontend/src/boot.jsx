// Entry file. Loads the Arabic text before the app, because many screens read
// their labels once, when their file loads. English visitors skip the download.
import { isRTL, setMessages } from './lib/i18n.js';

const LANG_CACHE = 'smartmappia-lang';

// sw.js shows alerts while the app is closed and cannot read localStorage, so
// it gets its own copy of the Arabic text here.
async function shareWithAlerts(messages) {
  if (!('caches' in window)) return;
  if (!messages) {
    await caches.delete(LANG_CACHE);
    return;
  }
  const cache = await caches.open(LANG_CACHE);
  await cache.put('/ar.json', new Response(JSON.stringify(messages)));
}

async function start() {
  let messages = null;
  if (isRTL) {
    try {
      messages = (await import('./i18n/ar.json')).default;
      setMessages(messages);
    } catch {
      // Offline or a failed download: the app still opens, in English.
    }
  }
  shareWithAlerts(messages).catch(() => {});
  await import('./main.jsx');
}

start();
