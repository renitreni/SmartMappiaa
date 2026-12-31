import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { titleForPath } from '../lib/pageTitles';
import { tr } from '../lib/i18n.js';

/** Keeps the browser tab title in step with in-app navigation. */
export default function RouteTitle() {
  const { pathname } = useLocation();
  const loadedPath = useRef(pathname);

  useEffect(() => {
    // The server already sent the right title for the page that was opened,
    // including restaurant names this list does not know.
    if (loadedPath.current === pathname) return;
    loadedPath.current = null;
    document.title = tr(titleForPath(pathname));
  }, [pathname]);

  return null;
}
