import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { API_BASE } from '../lib/api';
import { tr } from '../../lib/i18n.js';

function ReceiptDialog({ url, code, close }) {
  const dialog = useRef(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const element = dialog.current;
    element.showModal();
    let localUrl;
    async function load() {
      try {
        const response = await fetch(url.startsWith('/api/') ? API_BASE + url : url, {
          signal: controller.signal, cache: 'no-store', referrerPolicy: 'no-referrer',
        });
        if (!response.ok) throw new Error();
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        if (!blob.size || !['application/pdf', 'image/png', 'image/jpeg'].includes(blob.type)) throw new Error();
        localUrl = URL.createObjectURL(blob);
        setFile({ url: localUrl, pdf: blob.type === 'application/pdf' });
      } catch {
        if (!controller.signal.aborted) setError(tr('Receipt unavailable. Refresh the orders list and try again. If it still fails, the file may be missing.'));
      }
    }
    load();
    return () => {
      controller.abort();
      if (localUrl) URL.revokeObjectURL(localUrl);
      element.close();
    };
  }, [url]);

  return createPortal(
    <dialog ref={dialog} onCancel={close} aria-label={tr('Payment proof')}
      className="m-auto w-[94vw] max-w-4xl rounded-2xl bg-white p-4 backdrop:bg-black/60">
      <div className="mb-3 flex items-center justify-between gap-3 text-sm">
        <strong className="break-all">{tr('Payment proof · {code}', { code })}</strong>
        <button type="button" onClick={close} className="rounded-lg border px-3 py-2 font-bold">{tr('Close')}</button>
      </div>
      {error ? <p role="alert" className="text-red-700">{error}</p> : !file ? (
        <p role="status">{tr('Loading receipt…')}</p>
      ) : (
        <>
          <a href={file.url} target="_blank" rel="noreferrer" className="mb-3 block font-bold underline">
            {tr('Open {value} in a new tab', { value: file.pdf ? 'PDF' : tr('image') })}
          </a>
          {file.pdf ? (
            <iframe title={tr('PDF payment proof')} src={file.url} className="h-[66vh] w-full border-0" />
          ) : (
            <img src={file.url} alt={tr('Payment receipt')} className="mx-auto max-h-[66vh] max-w-full object-contain"
              onError={() => setError(tr('The receipt image could not be displayed.'))} />
          )}
        </>
      )}
    </dialog>, document.body
  );
}

export default function PaymentProof({ order }) {
  const [open, setOpen] = useState(false);
  const url = order.proofUrl || order.stc_pay_screenshot_url;
  if (!url) return null;
  return (
    <>
      <button type="button" className="rounded-lg bg-brand-peach px-3 py-2 text-xs font-bold text-brand-rust hover:underline"
        onClick={() => setOpen(true)}>{tr('View proof')}</button>
      {open && <ReceiptDialog key={url} url={url} code={order.orderCode || order.order_code} close={() => setOpen(false)} />}
    </>
  );
}
