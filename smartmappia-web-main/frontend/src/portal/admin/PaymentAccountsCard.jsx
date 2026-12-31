// ---------------------------------------------------------------------
// Admin - where customers send their money (STC Pay and bank account).
// Any admin can see it; only a super admin can change it, and the server
// checks that again. Customers see these details when they pay an order.
// ---------------------------------------------------------------------
import { useState } from 'react';
import { Landmark, Save } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/AuthProvider';
import { notifySuccess } from '../lib/notify';
import { Card, Field, inputClass, btnPrimary } from '../components/ui';
import { tr } from '../../lib/i18n.js';

const EMPTY = { stc_number: '', stc_name: '', bank_name: '', bank_account_name: '', bank_iban: '' };
const fill = (saved) => ({ main: { ...EMPTY, ...saved?.main }, food: { ...EMPTY, ...saved?.food } });

const SETS = [
  { id: 'main', title: tr('Main account'), hint: tr('Used for everything: rides, food and the shop. Fill in STC Pay, the bank account, or both.') },
  { id: 'food', title: tr('Separate food account (optional)'), hint: tr('Only if food money should go somewhere else. Leave it empty to use the main account.') },
];

export default function PaymentAccountsCard({ initial }) {
  const { isSuperAdmin } = useAuth();
  const [form, setForm] = useState(() => fill(initial));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.adminUpdateSettings({ payment_accounts: form });
      setForm(fill(res.payment_accounts));
      notifySuccess(tr('Payment accounts saved. Customers see them within a minute.'));
    } catch (err) {
      setError(err.message || tr('Could not save the payment accounts.'));
    } finally {
      setBusy(false);
    }
  }

  const input = (set, key, label, placeholder, extra = {}) => (
    <Field label={label}>
      <input
        className={inputClass}
        value={form[set][key]}
        onChange={(e) => setForm({ ...form, [set]: { ...form[set], [key]: e.target.value } })}
        placeholder={placeholder}
        disabled={!isSuperAdmin || busy}
        maxLength={80}
        autoComplete="off"
        {...extra}
      />
    </Field>
  );

  return (
    <Card className="p-4 max-w-xl">
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-start gap-3">
          <Landmark className="w-5 h-5 text-brand-orange mt-0.5 shrink-0" />
          <div>
            <h3 className="font-semibold">{tr('Payment accounts')}</h3>
            <p className="text-sm text-gray-500 mt-1">
              {tr('Where customers send their money. They see these details when they pay, so check every digit.')}
            </p>
          </div>
        </div>

        {SETS.map(({ id, title, hint }) => (
          <fieldset key={id} className="border-t border-brand-border pt-4 space-y-4">
            <legend className="sr-only">{title}</legend>
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-xs text-gray-500 mt-1">{hint}</p>
            </div>
            {input(id, 'stc_number', tr('STC mobile number or STC Bank IBAN'), tr('05XXXXXXXX or SA followed by 22 digits'))}
            {input(id, 'stc_name', tr('Name on the STC account'), tr('Full name'))}
            {input(id, 'bank_name', tr('Bank name'), tr('e.g. Al Rajhi Bank'))}
            {input(id, 'bank_account_name', tr('Bank account name'), tr('Exactly as the bank has it'))}
            {input(id, 'bank_iban', 'IBAN', tr('SA followed by 22 digits'))}
          </fieldset>
        ))}

        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

        {isSuperAdmin ? (
          <button type="submit" className={btnPrimary} disabled={busy}>
            <Save className="w-4 h-4" />
            {busy ? tr('Saving...') : tr('Save payment accounts')}
          </button>
        ) : (
          <p className="text-sm text-gray-500">{tr('Only a super admin can change these.')}</p>
        )}
      </form>
    </Card>
  );
}
