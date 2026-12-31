// ---------------------------------------------------------------------
// A driver's uploaded documents. Tap one to see it full width, then verify
// or reject it. After each one the next unchecked document opens.
// ---------------------------------------------------------------------
import { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck, Camera, Car, Check, ChevronLeft, ChevronRight, ExternalLink, FileText, IdCard, Shield, X,
} from 'lucide-react';
import { api, API_BASE } from '../lib/api';
import { Badge, btnGhost, btnPrimary, inputClass } from '../components/ui';
import { Loading, RecordDialog } from '../components/RecordDialog';
import { tr } from '../../lib/i18n.js';

const DOCS = {
  national_id: [tr('National ID / Iqama'), IdCard],
  license: [tr('Driving license'), IdCard],
  vehicle_registration: [tr('Vehicle registration (Istimara)'), FileText],
  insurance: [tr('Vehicle insurance'), Shield],
  tga_permit: [tr('TGA ride-hailing permit'), BadgeCheck],
  profile_photo: [tr('Driver photo'), Camera],
  vehicle_photo: [tr('Vehicle photo + plate'), Car],
};
const docInfo = (type) => DOCS[type] || [type, FileText];
const fileUrl = (doc) => (doc.url?.startsWith('/api/') ? API_BASE + doc.url : doc.url);

function DocStatus({ status }) {
  if (status === 'verified') return <Badge tone="green">{tr('Verified')}</Badge>;
  if (status === 'rejected') return <Badge tone="red">{tr('Rejected')}</Badge>;
  if (status === 'expired') return <Badge tone="red">{tr('Expired')}</Badge>;
  return <Badge tone="amber">{tr('Waiting')}</Badge>;
}

function DocPreview({ doc, label }) {
  const [broken, setBroken] = useState(false);
  const url = fileUrl(doc);
  if (!url) return <p className="rounded-xl bg-brand-surface p-6 text-center text-sm text-brand-grey">{tr('This file is unavailable.')}</p>;
  // iPhones show only the first page of a PDF inside a page, so it opens on its own.
  const pdf = doc.mime_type === 'application/pdf' || /\.pdf$/i.test(doc.file_name || '');
  return (
    <div className="space-y-2">
      {!pdf && !broken && (
        <img src={url} alt={label} referrerPolicy="no-referrer" onError={() => setBroken(true)}
          className="block w-full min-h-32 max-h-[52dvh] rounded-xl bg-brand-surface object-contain" />
      )}
      {broken && <p className="rounded-xl bg-brand-surface p-6 text-center text-sm text-brand-grey">{tr('The photo could not be shown here.')}</p>}
      <a href={url} target="_blank" rel="noreferrer" className={`${btnGhost} w-full`}>
        <ExternalLink className="w-4 h-4" /> {pdf ? tr('Open the PDF') : tr('Open full size')}
      </a>
    </div>
  );
}

function ReviewDialog({ docs, index, onIndex, onReview }) {
  const doc = docs[index];
  const [label] = docInfo(doc.doc_type);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function review(status) {
    setBusy(true);
    setError('');
    try {
      await onReview(doc, status, reason.trim());
    } catch (err) {
      setError(err.message || tr('Could not save. Please try again.'));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button type="button" aria-label={tr('Previous document')} disabled={index === 0 || busy}
          onClick={() => onIndex(index - 1)} className={`${btnGhost} !px-3`}><ChevronLeft className="w-5 h-5" /></button>
        <div className="text-center min-w-0">
          <p className="font-bold text-brand-black">{label}</p>
          <p className="text-xs text-brand-grey mt-0.5 mb-1.5">{tr('{index} of {length}', { index: index + 1, length: docs.length })}</p>
          <DocStatus status={doc.status} />
        </div>
        <button type="button" aria-label={tr('Next document')} disabled={index === docs.length - 1 || busy}
          onClick={() => onIndex(index + 1)} className={`${btnGhost} !px-3`}><ChevronRight className="w-5 h-5" /></button>
      </div>

      <DocPreview doc={doc} label={label} />

      {doc.status === 'rejected' && doc.rejection_reason && (
        <p className="text-sm text-red-700">{tr('Reason given: {rejection_reason}', { rejection_reason: doc.rejection_reason })}</p>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}

      {rejecting ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); review('rejected'); }}>
          <label className="block text-sm font-semibold">
            {tr('Why is it rejected?')}
            <input required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder={tr('e.g. The photo is blurry')} className={`${inputClass} mt-1.5 font-normal`} />
          </label>
          <p className="text-xs text-brand-grey">{tr('The driver sees this reason and cannot take jobs until it is fixed.')}</p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" disabled={busy} onClick={() => setRejecting(false)} className={btnGhost}>{tr('Back')}</button>
            <button type="submit" disabled={busy || !reason.trim()} className={`${btnPrimary} !bg-red-600`}>
              {busy ? tr('Saving...') : tr('Reject')}
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <button type="button" disabled={busy || doc.status === 'rejected'} onClick={() => setRejecting(true)}
            className={`${btnGhost} !text-red-600`}><X className="w-4 h-4" /> {tr('Reject')}</button>
          <button type="button" disabled={busy || doc.status === 'verified'} onClick={() => review('verified')}
            className={btnPrimary}><Check className="w-4 h-4" /> {busy ? tr('Saving...') : tr('Verify')}</button>
        </div>
      )}
    </div>
  );
}

export default function DriverDocuments({ driverId, driverName, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [index, setIndex] = useState(null);
  const [changed, setChanged] = useState(false);

  const load = useCallback(() => api.adminDriverDocuments(driverId)
    .then(setData)
    .catch(() => setError(tr('Could not load the documents.'))), [driverId]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <Loading error={error} retry={() => { setError(''); load(); }} />;

  const docs = data.documents || [];
  const verified = docs.filter((doc) => doc.status === 'verified').length;
  const missing = (data.requiredTypes || []).filter((type) => !docs.some((doc) => doc.doc_type === type));

  async function review(doc, status, reason) {
    await api.adminReviewDoc(driverId, doc.id, { status, rejection_reason: status === 'rejected' ? reason : null });
    const next = docs.map((item) => (item.id === doc.id
      ? { ...item, status, rejection_reason: status === 'rejected' ? reason : null } : item));
    setData({ ...data, documents: next });
    setChanged(true);
    // The next one still waiting, going round to the start if needed.
    const from = docs.indexOf(doc);
    const order = [...next.keys()].map((step) => (from + 1 + step) % next.length);
    const waiting = order.find((position) => next[position].status === 'pending');
    if (waiting === undefined) close(true);
    else setIndex(waiting);
  }

  function close(saved = changed) {
    setIndex(null);
    setChanged(false);
    if (saved) onChanged();
  }

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h3 className="font-bold text-brand-black">{tr('Documents')}</h3>
        {docs.length > 0 && <p className="text-xs text-brand-grey tabular-nums">{tr('{verified} of {length} verified', { verified, length: docs.length })}</p>}
      </div>
      {docs.length === 0 ? <p className="text-sm text-brand-grey">{tr('No documents uploaded yet.')}</p> : (
        <ul className="space-y-2">
          {docs.map((doc, position) => {
            const [label, Icon] = docInfo(doc.doc_type);
            return (
              <li key={doc.id}>
                <button type="button" aria-haspopup="dialog" onClick={() => setIndex(position)}
                  className="flex w-full min-h-14 items-center gap-3 rounded-xl border border-brand-border bg-white px-3 py-2.5 text-start hover:border-brand-orange cursor-pointer">
                  <Icon className="w-5 h-5 shrink-0 text-brand-grey" aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-sm font-semibold text-brand-dark">{label}</span>
                  <DocStatus status={doc.status} />
                  <ChevronRight className="w-4 h-4 shrink-0 text-brand-grey" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {docs.length > 0 && missing.length > 0 && (
        <p className="mt-3 text-sm text-amber-800">{tr('Not uploaded yet: {join}', { join: missing.map((type) => docInfo(type)[0]).join(', ') })}</p>
      )}
      {index !== null && (
        <RecordDialog title={driverName} onClose={() => close()} wide>
          <ReviewDialog key={docs[index].id} docs={docs} index={index} onIndex={setIndex} onReview={review} />
        </RecordDialog>
      )}
    </section>
  );
}
