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
import { Card, Field, Spinner, inputClass, btnPrimary, btnGhost } from '../components/ui';
import DriverRecord from '../components/DriverRecord';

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
      const record = await api.adminDriverPayout(driver.id, { amount: Number(amount), method, reference: reference.trim() || null });
      notifySuccess('Payout recorded.');
      onSaved(record);
    } catch (err) {
      setError(err.message || 'Could not record the payout.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-xl border border-brand-border p-4">
      <p className="text-sm text-brand-dark">
        {driver.cashOwed > 0
          ? `Owed ${fmtSAR(driver.owed)}, less ${fmtSAR(Math.min(driver.owed, driver.cashOwed))} cash the driver holds. Send ${fmtSAR(most)}.`
          : `Send ${fmtSAR(most)}.`}
        {' '}Send the money first, then record it here.
      </p>
      <Field label="Amount sent (SAR)">
        <input className={inputClass} type="number" min="0" max={most} step="0.01" required
          value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label="Sent by">
        <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="bank_transfer">Bank transfer</option>
          <option value="stcpay">STC Pay</option>
          <option value="cash">Cash</option>
        </select>
      </Field>
      <Field label="Transfer reference (optional)">
        <input className={inputClass} maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving...' : 'Record payout'}</button>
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
      notifySuccess('Cash received recorded.');
      onSaved(await api.adminDriverEarnings(driver.id));
    } catch (err) {
      setError(err.message || 'Could not record the cash.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-xl border border-brand-border p-4">
      <p className="text-sm text-brand-dark">
        The driver holds {fmtSAR(driver.cashOwed)} from cash jobs. If they handed some over, record it here.
      </p>
      <Field label="Cash received (SAR)">
        <input className={inputClass} type="number" min="0.01" max={driver.cashOwed} step="0.01" required
          value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className={btnGhost}>{busy ? 'Saving...' : 'Record cash received'}</button>
    </form>
  );
}

export default function DriverPayPanel({ onChange }) {
  const [drivers, setDrivers] = useState(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [record, setRecord] = useState(null);

  const load = useCallback(() => api.adminDriverBalances()
    .then((res) => { setDrivers(res.drivers); setFailed(false); })
    .catch(() => setFailed(true)), []);
  useEffect(() => { load(); }, [load]);

  // Balances and the open record change together.
  async function saved(next) {
    setRecord(next);
    await load();
    onChange?.();
  }

  async function toggle(id) {
    setRecord(null);
    if (openId === id) return setOpenId(null);
    setOpenId(id);
    try { setRecord(await api.adminDriverEarnings(id)); } catch { setOpenId(null); }
    return undefined;
  }

  if (failed) return <Card className="p-4"><p role="alert" className="text-sm text-red-700">Could not load driver pay.</p></Card>;
  if (!drivers || drivers.length === 0) return null;

  return (
    <Card className="overflow-hidden min-w-0">
      <div className="p-4 sm:p-5 flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-brand-orange/12 text-brand-orange flex items-center justify-center shrink-0">
          <HandCoins className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <p className="font-black text-brand-black">Driver pay</p>
          <p className="text-xs text-brand-grey mt-0.5">What each driver is owed, and a record of what you sent.</p>
        </div>
      </div>
      <div className="divide-y divide-brand-border border-t border-brand-border">
        {drivers.map((d) => (
          <div key={d.id} className="p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-brand-dark text-sm truncate">{d.fullName || 'Driver'}</p>
                <p className="text-xs text-brand-grey tabular-nums">
                  {d.balance >= 0 ? `To pay ${fmtSAR(d.balance)}` : `Owes SmartMappia ${fmtSAR(-d.balance)}`}
                </p>
              </div>
              <button type="button" onClick={() => toggle(d.id)} aria-expanded={openId === d.id}
                className={btnGhost + ' !py-2 !px-3.5 !text-xs shrink-0'}>
                {openId === d.id ? 'Close' : 'View and pay'}
              </button>
            </div>
            {openId === d.id && (record ? (
              <>
                {d.owed > 0 && (
                  <PayoutForm key={`pay-${d.owed}-${d.cashOwed}`} driver={d} onSaved={saved} />
                )}
                {d.cashOwed > 0 && (
                  <CashForm key={`cash-${d.owed}-${d.cashOwed}`} driver={d} onSaved={saved} />
                )}
                <DriverRecord record={record} />
              </>
            ) : <Spinner />)}
          </div>
        ))}
      </div>
    </Card>
  );
}
