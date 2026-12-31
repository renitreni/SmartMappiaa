import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { newVersionIsLive } from '../portal/lib/appVersion';
import { isNativeApp } from '../portal/lib/platformView';
import { tr } from '../lib/i18n.js';

const CHECK_EVERY = 5 * 60 * 1000;
const LATER_FOR = 10 * 60 * 1000;

/**
 * Tells someone whose tab or installed app is still open that a new version is
 * live. Phones keep an app open for days, and until it reloads it runs the old
 * version. Never reloads by itself: they may be halfway through a form.
 */
export default function UpdatePrompt() {
  const [ready, setReady] = useState(false);
  const quietUntil = useRef(0);

  useEffect(() => {
    // Android and iPhone builds carry their own files and update through the
    // store or a new download, not by reloading.
    if (isNativeApp() || !import.meta.env.PROD) return undefined;
    let lastCheck = Date.now();
    const show = () => { if (Date.now() >= quietUntil.current) setReady(true); };
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 20000) return;
      lastCheck = Date.now();
      newVersionIsLive().then((yes) => { if (yes) show(); }).catch(() => { /* offline: next time */ });
    };
    const timer = setInterval(check, CHECK_EVERY);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    // A screen that loads on demand is gone after an update.
    window.addEventListener('vite:preloadError', show);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('vite:preloadError', show);
    };
  }, []);

  if (!ready) return null;
  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/40 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <div role="alertdialog" aria-labelledby="update-title" aria-describedby="update-text"
        className="w-full max-w-sm rounded-2xl border border-brand-border bg-white p-5 text-center shadow-2xl">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-orange/10 text-brand-orange">
          <RefreshCw className="h-6 w-6" />
        </span>
        <p id="update-title" className="mt-3 text-lg font-black text-brand-black">{tr('A new version is ready')}</p>
        <p id="update-text" className="mt-1 text-sm leading-relaxed text-brand-grey">
          {tr('Update now to get the latest fixes. It takes a few seconds and you stay signed in.')}
        </p>
        <button type="button" autoFocus onClick={() => window.location.reload()}
          className="mt-4 w-full cursor-pointer rounded-xl bg-brand-orange-deep px-4 py-3 text-sm font-black text-white">
          {tr('Update now')}
        </button>
        <button type="button"
          onClick={() => { quietUntil.current = Date.now() + LATER_FOR; setReady(false); }}
          className="mt-1 w-full cursor-pointer px-4 py-2.5 text-sm font-bold text-brand-grey">
          {tr('Later')}
        </button>
      </div>
    </div>
  );
}
