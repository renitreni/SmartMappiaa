// ---------------------------------------------------------------------
// Admin - pay drivers. Shows what each driver is owed after the cash they
// already hold, and records a transfer once it has been sent, or cash the
// driver has handed over. It does not move any money itself.
// ---------------------------------------------------------------------
import { useCallback, useEffect, useState } from 'react';
import { HandCoins } from 'lucide-react';
import { api } from '../lib/api';
import { fmtSAR } from '../lib/constants';
import { notifySuccess } from '../lib/notify';
import { Card, Field, inputClass, btnPrimary, btnGhost } from '../components/ui';
import DriverRecord from '../components/DriverRecord';
import { tr } from '../../lib/i18n.js';

function PayoutForm({ driver, onSaved }) {
  const most = Math.max(0, driver.balance);
  const [amount, setAmount] = useState(most.toFixed(2));
  const [method, setMethod] = useState('bank_transfer');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.adminDriverPayout(driver.id, { amount: Number(amount), method, reference: reference.trim() || null });
      notifySuccess(tr('Payout recorded.'));
      onSaved();
    } catch (err) {
      setError(err.message || tr('Could not record the payout.'));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-xl border border-brand-border p-4">
      <p className="text-sm text-brand-dark">
        {driver.cashOwed > 0
          ? tr('Owed {owed}, less {owed2} cash the driver holds. Send {most}.', { owed: fmtSAR(driver.owed), owed2: fmtSAR(Math.min(driver.owed, driver.cashOwed)), most: fmtSAR(most) })
          : tr('Send {most}.', { most: fmtSAR(most) })}
        {' '}{tr('Send the money first, then record it here.')}
      </p>
      <Field label={tr('Amount sent (SAR)')}>
        <input className={inputClass} type="number" min="0" max={most} step="0.01" required
          value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label={tr('Sent by')}>
        <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="bank_transfer">{tr('Bank transfer')}</option>
          <option value="stcpay">{tr('STC Pay')}</option>
          <option value="cash">{tr('Cash')}</option>
        </select>
      </Field>
      <Field label={tr('Transfer reference (optional)')}>
        <input className={inputClass} maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className={btnPrimary}>{busy ? tr('Saving...') : tr('Record payout')}</button>
    </form>
  );
}

function CashForm({ driver, onSaved }) {
  const [amount, setAmount] = useState(driver.cashOwed.toFixed(2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.adminSettleDriverCash(driver.id, { amount: Number(amount) });
      notifySuccess(tr('Cash received recorded.'));
      onSaved();
    } catch (err) {
      setError(err.message || tr('Could not record the cash.'));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-xl border border-brand-border p-4">
      <p className="text-sm text-brand-dark">
        {tr('The driver holds {cashOwed} from cash jobs. If they handed some over, record it here.', { cashOwed: fmtSAR(driver.cashOwed) })}
      </p>
      <Field label={tr('Cash received (SAR)')}>
        <input className={inputClass} type="number" min="0.01" max={driver.cashOwed} step="0.01" required
          value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className={btnGhost}>{busy ? tr('Saving...') : tr('Record cash received')}</button>
    </form>
  );
}

export default function DriverPayPanel({ onChange }) {
  const [drivers, setDrivers] = useState(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [version, setVersion] = useState(0); // reloads the open record after a change

  const load = useCallback(() => api.adminDriverBalances()
    .then((res) => { setDrivers(res.drivers); setFailed(false); })
    .catch(() => setFailed(true)), []);
  useEffect(() => { load(); }, [load]);

  // Balances and the open record change together.
  async function saved() {
    setVersion((n) => n + 1);
    await load();
    onChange?.();
  }

  if (failed) return <Card className="p-4"><p role="alert" className="text-sm text-red-700">{tr('Could not load driver pay.')}</p></Card>;
  if (!drivers || drivers.length === 0) return null;

  return (
    <Card className="overflow-hidden min-w-0">
      <div className="p-4 sm:p-5 flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-brand-orange/12 text-brand-orange flex items-center justify-center shrink-0">
          <HandCoins className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <p className="font-black text-brand-black">{tr('Driver pay')}</p>
          <p className="text-xs text-brand-grey mt-0.5">{tr('What each driver is owed, and a record of what you sent.')}</p>
        </div>
      </div>
      <div className="divide-y divide-brand-border border-t border-brand-border">
        {drivers.map((d) => (
          <div key={d.id} className="p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-brand-dark text-sm truncate">{d.fullName || tr('Driver')}</p>
                <p className="text-xs text-brand-grey tabular-nums">
                  {d.balance >= 0 ? tr('To pay {balance}', { balance: fmtSAR(d.balance) }) : tr('Owes SmartMappia {fmtSAR}', { fmtSAR: fmtSAR(-d.balance) })}
                </p>
              </div>
              <button type="button" onClick={() => setOpenId(openId === d.id ? null : d.id)} aria-expanded={openId === d.id}
                className={btnGhost + ' !py-2 !px-3.5 !text-xs shrink-0'}>
                {openId === d.id ? tr('Close') : tr('View and pay')}
              </button>
            </div>
            {openId === d.id && (
              <>
                {d.owed > 0 && (
                  <PayoutForm key={`pay-${d.owed}-${d.cashOwed}`} driver={d} onSaved={saved} />
                )}
                {d.cashOwed > 0 && (
                  <CashForm key={`cash-${d.owed}-${d.cashOwed}`} driver={d} onSaved={saved} />
                )}
                <DriverRecord key={`record-${version}`}
                  loadPage={(view) => api.adminDriverEarnings(d.id, view)}
                  loadJob={(kind, code) => api.adminDriverJob(d.id, kind, code)} />
              </>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
