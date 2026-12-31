// ---------------------------------------------------------------------
// The pop-up behind a job, payment or order record, and the parts it is
// made of. Closes with the button, Escape, or a tap outside.
// ---------------------------------------------------------------------
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { API_BASE } from '../lib/api';
import { Spinner, btnGhost } from './ui';
import { tr } from '../../lib/i18n.js';

export function RecordDialog({ title, code, onClose, wide = false, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    const { overflow } = document.body.style;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      dialog.close();
    };
  }, []);

  return createPortal(
    <dialog ref={ref} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={`m-auto ${wide ? 'w-[min(42rem,94vw)]' : 'w-[min(30rem,94vw)]'} max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white p-0 text-brand-dark backdrop:bg-black/60`}>
      <div className="p-5 space-y-4">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-black text-brand-black">{title}</h2>
            {code && <p className="text-[11px] text-brand-grey font-mono break-all">{code}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={tr('Close')}
            className="p-3 -mt-2 -me-2 rounded-xl text-brand-grey hover:bg-brand-surface cursor-pointer shrink-0">
            <X className="w-5 h-5" />
          </button>
        </header>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

export function Loading({ error, retry }) {
  if (!error) return <div role="status" aria-label={tr('Loading')} className="flex justify-center py-10"><Spinner /></div>;
  return (
    <div className="py-4 text-center space-y-3">
      <p role="alert" className="text-sm text-red-700">{error}</p>
      <button type="button" onClick={retry} className={btnGhost}>{tr('Try again')}</button>
    </div>
  );
}

// rows: [label, value, strong]; a row without a value is left out.
// `items`: the label is a dish name, so it wraps and the short value does not.
export function Details({ title, rows, items = false }) {
  const shown = rows.filter(([, value]) => value != null && value !== '');
  if (shown.length === 0) return null;
  return (
    <section className="border-t border-brand-border pt-3">
      {title && <h3 className="text-xs font-bold text-brand-grey mb-2">{title}</h3>}
      <dl className="space-y-1.5 text-sm">
        {shown.map(([label, value, strong], index) => (
          <div key={`${label}-${index}`} className="flex justify-between gap-4">
            <dt className={`text-brand-grey ${items ? 'min-w-0 break-words' : 'shrink-0'}`}>{label}</dt>
            <dd className={`text-end tabular-nums ${items ? 'shrink-0 whitespace-nowrap' : 'min-w-0 break-words'} ${strong ? 'font-extrabold text-brand-orange-deep' : 'font-semibold text-brand-dark'}`}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Photos({ photos }) {
  const [large, setLarge] = useState(null);
  const [broken, setBroken] = useState({});
  const list = [['pickup', tr('Pickup')], ['delivery', tr('Drop-off')]].filter(([key]) => photos?.[key]);
  if (list.length === 0) return null;
  return (
    <section className="border-t border-brand-border pt-3">
      <h3 className="text-xs font-bold text-brand-grey mb-2">{tr('Delivery photos')}</h3>
      <div className="grid grid-cols-2 gap-3">
        {list.map(([key, label]) => (
          <figure key={key} className={large === key ? 'col-span-2' : ''}>
            {broken[key] ? (
              <p className="h-32 flex items-center justify-center rounded-xl bg-brand-surface text-xs text-brand-grey">
                {tr('Photo unavailable')}
              </p>
            ) : (
              <button type="button" onClick={() => setLarge(large === key ? null : key)}
                aria-label={tr('{value} the {toLowerCase} photo', { value: large === key ? tr('Shrink') : tr('Enlarge'), toLowerCase: label.toLowerCase() })}
                className="block w-full cursor-pointer">
                <img src={photos[key].startsWith('/api/') ? API_BASE + photos[key] : photos[key]}
                  alt={tr('{label} by the driver', { label })} referrerPolicy="no-referrer"
                  onError={() => setBroken((b) => ({ ...b, [key]: true }))}
                  className={`w-full rounded-xl bg-brand-surface ${large === key ? 'max-h-[60vh] object-contain' : 'h-32 object-cover'}`} />
              </button>
            )}
            <figcaption className="mt-1 text-[11px] text-brand-grey">{label}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
