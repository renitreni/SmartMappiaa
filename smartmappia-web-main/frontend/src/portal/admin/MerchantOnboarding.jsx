import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { Field, btnPrimary, btnGhost, inputClass } from '../components/ui';
import PasswordInput from '../components/PasswordInput';
import MerchantForm from './MerchantForm';
import { saveBusiness, saveOwner } from './merchantOnboarding';
import { tr } from '../../lib/i18n.js';

export default function MerchantOnboarding({ vertical, initial, onClose, onRefresh }) {
  const dialog = useRef(null);
  const [business, setBusiness] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [password, setPassword] = useState('');
  const [success, setSuccess] = useState('');
  const noun = vertical === 'shop' ? 'Store' : 'Restaurant';
  const reset = Boolean(business?.ownerId);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function create(form) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setBusiness(await saveBusiness(api, vertical, form));
      if (dialog.current) dialog.current.scrollTop = 0;
      onRefresh();
    } catch (err) {
      setError(Array.isArray(err.details) ? err.details.join('. ') : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitOwner(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const result = await saveOwner(api, vertical, business, { ...fields, password }, confirmation);
      if (result.confirmation) {
        setConfirmation(result.confirmation);
        return;
      }
      setPassword('');
      setSuccess(result.message);
      onRefresh();
    } catch (err) {
      setConfirmation(null);
      setError(err.message);
      if (err.status === 0 || err.status >= 500 || err.status === 409) onRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="merchant-title"
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      className="m-auto w-[min(96vw,36rem)] max-h-[92dvh] overflow-y-auto rounded-3xl bg-white p-5 sm:p-6 text-brand-dark backdrop:bg-brand-dark/50">
      <h2 id="merchant-title" className="text-xl font-bold mb-3">
        {business ? business.name : `${tr('Add')} ` + tr(noun).toLowerCase()}
      </h2>
      {!business ? (
        <>
          <p className="mb-4 text-sm">{tr('Step 1 of 2 · Save as inactive, then link the owner.')}</p>
          <MerchantForm noun={noun} onboarding busy={busy} onSave={create} onCancel={onClose}
            categoryLabel={vertical === 'shop' ? tr('Store category') : tr('Cuisine type')}
            categoryPlaceholder={vertical === 'shop' ? tr('e.g. Groceries') : tr('e.g. Lebanese')} />
        </>
      ) : success ? (
        <div className="space-y-4">
          <p role="status" className="rounded-xl p-4 bg-green-100 text-green-800">{success}</p>
          {!business.is_active && <p>{tr('Still inactive. Use Edit to list it when ready.')}</p>}
          <button className={btnPrimary} onClick={onClose}>{tr('Done')}</button>
        </div>
      ) : (
        <form onSubmit={submitOwner} autoComplete="off" className="space-y-4">
          <p className="text-sm">{reset ? `${tr('Reset password for')} ` + (business.owner?.email || tr('the linked owner'))
            : initial ? tr('Link an owner to this saved business.') : tr('Step 2 of 2 · Saved as inactive. Link the owner.')}</p>
          <fieldset disabled={busy} className="space-y-4 min-w-0">
            {!reset && <>
              <Field label={tr('Owner email')}><input name="email" required type="email" maxLength={200}
                className={inputClass} onChange={() => { setConfirmation(null); setError(''); }} /></Field>
              <Field label={tr('Owner name')}><input name="full_name" required maxLength={120} className={inputClass} /></Field>
              <Field label={tr('Phone')}><input name="phone" type="tel" required maxLength={40} className={inputClass} /></Field>
            </>}
            <Field label={reset ? tr('New password') : tr('Initial password')}>
              <PasswordInput required value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password" placeholder={tr('8 to 128 characters')} />
            </Field>
            <p className="text-sm">{tr('Give the password to the owner in person.')}</p>
            {confirmation && (
              <div role="alert" className="rounded-xl p-4 bg-brand-peach text-brand-rust">
                <strong>{tr('{email} already has an account.', { email: confirmation.email })}</strong>
                <p>{tr('Linking it resets its password, enables sign-in, replaces its name and phone, and changes its role to merchant.')}</p>
                <label className="mt-3 flex gap-2 items-start font-bold">
                  <input type="checkbox" required className="mt-1" /> {tr('I confirm reuse and password reset for this account.')}
                </label>
              </div>
            )}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className={btnPrimary}>
              {busy ? tr('Saving…') : reset ? tr('Set new password') : confirmation ? tr('Reset password and link') : tr('Link owner')}
            </button>
            <button type="button" disabled={busy} onClick={onClose} className={btnGhost}>
              {reset ? tr('Cancel') : tr('Finish later')}
            </button>
          </div>
          {!reset && <p className="text-sm">{tr('You can resume from “Set up owner” in the business row.')}</p>}
        </form>
      )}
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-100 text-red-800 p-3">{error}</p>}
    </dialog>
  );
}
