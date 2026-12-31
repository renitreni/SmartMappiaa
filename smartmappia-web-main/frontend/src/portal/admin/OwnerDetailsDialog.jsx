import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { notifySuccess } from '../lib/notify';
import { Field, btnPrimary, btnGhost, inputClass } from '../components/ui';
import { tr } from '../../lib/i18n.js';

export default function OwnerDetailsDialog({ business, onClose, onSaved }) {
  const dialog = useRef(null);
  const [owner, setOwner] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    let active = true;
    api.adminOwnerDetails(business.id).then(({ owner }) => {
      if (!active) return;
      if (owner.id !== business.ownerId) {
        setError(tr('The linked owner changed. Refresh the list and try again.'));
      } else {
        setOwner(owner);
      }
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; modal.close(); };
  }, [business.id, business.ownerId]);

  async function save(event) {
    event.preventDefault();
    if (busy || !owner) return;
    const fields = new FormData(event.currentTarget);
    const full_name = fields.get('full_name').trim();
    if (!full_name) return setError(tr('Enter the owner’s name.'));
    setError('');
    setBusy(true);
    try {
      await api.adminUpdateOwnerDetails(business.id, {
        ownerId: owner.id, full_name, email: fields.get('email').trim(),
        phone: fields.get('phone').trim() || null,
      });
      notifySuccess(tr('Owner details updated.'));
      onSaved();
    } catch (err) {
      setError(err.details?.[0] || err.message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="owner-details-title"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
      className="m-auto w-[min(94vw,30rem)] max-h-[92dvh] overflow-y-auto rounded-3xl bg-white p-6 text-brand-dark backdrop:bg-brand-dark/50">
      <h2 id="owner-details-title" className="text-xl font-bold">{tr('Edit owner details')}</h2>
      <p className="mt-1 mb-5 text-sm text-brand-grey">{business.name}</p>
      <form onSubmit={save} className="space-y-4">
        {owner ? (
          <fieldset disabled={busy} className="space-y-4">
            <Field label={tr('Full name')}>
              <input className={inputClass} name="full_name" defaultValue={owner.full_name || ''} maxLength={120} required />
            </Field>
            <Field label={tr('Sign-in email')}>
              <input className={inputClass} type="email" name="email" defaultValue={owner.email} maxLength={200} required />
            </Field>
            <p className="text-sm text-brand-grey">{tr('The owner will use this email with their current password.')}</p>
            <Field label={tr('Phone number')}>
              <input className={inputClass} type="tel" name="phone" defaultValue={owner.phone || ''} maxLength={40} />
            </Field>
          </fieldset>
        ) : !error && <p role="status">{tr('Loading owner details…')}</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose} disabled={busy}>{tr('Cancel')}</button>
          <button type="submit" className={btnPrimary} disabled={!owner || busy}>{busy ? tr('Saving…') : tr('Save changes')}</button>
        </div>
      </form>
    </dialog>
  );
}
