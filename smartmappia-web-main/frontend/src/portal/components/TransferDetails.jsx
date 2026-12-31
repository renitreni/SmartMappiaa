// ---------------------------------------------------------------------
// Where to send the money: STC Pay, a bank account, or both.
// Shared by food, shop and ride payment screens. `info` is the
// payment-info response; whichever of the two is missing is not offered.
// ---------------------------------------------------------------------
import { useState } from 'react';
import { CheckCircle2, Copy } from 'lucide-react';
import { tr } from '../../lib/i18n.js';

const groupIban = (iban) => String(iban || '').replace(/(.{4})(?=.)/g, '$1 ');

function Row({ label, value, copy, mono = false }) {
  const [copied, setCopied] = useState(false);
  async function copyValue() {
    try {
      await navigator.clipboard.writeText(copy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* no clipboard access: the value is still on screen */
    }
  }
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs text-brand-grey">{label}</p>
        <p className={`text-sm font-bold text-brand-dark break-words ${mono ? 'font-mono' : ''}`}>{value}</p>
      </div>
      {copy && (
        <button
          type="button"
          onClick={copyValue}
          aria-label={copied ? tr('{label} copied', { label }) : tr('Copy {label}', { label })}
          className="shrink-0 p-2 rounded-lg text-brand-grey hover:text-brand-orange-deep hover:bg-brand-surface cursor-pointer"
        >
          {copied ? <CheckCircle2 size={16} className="text-green-600" /> : <Copy size={16} />}
        </button>
      )}
    </div>
  );
}

export default function TransferDetails({ info }) {
  const stcOn = !!info.stcPay;
  const stcIban = /^SA\d/.test(info.stcPay?.number || '');
  const bank = info.bankTransfer;
  const box = 'rounded-xl border border-brand-border bg-brand-warm p-4 space-y-3';
  return (
    <div className="space-y-3">
      {stcOn && (
        <section className={box}>
          <h3 className="text-sm font-extrabold text-brand-black">{stcIban ? tr('STC Bank') : tr('STC Pay')}</h3>
          <Row
            label={stcIban ? 'IBAN' : tr('STC Pay number')}
            value={(stcIban ? groupIban(info.stcPay.number) : info.stcPay?.number) || 'Number pending'}
            copy={info.stcPay?.number}
            mono={stcIban}
          />
          <Row label={tr('Recipient')} value={info.stcPay?.recipientName} />
        </section>
      )}
      {stcOn && bank && <p className="text-center text-xs font-bold text-brand-grey">{tr('or')}</p>}
      {bank && (
        <section className={box}>
          <h3 className="text-sm font-extrabold text-brand-black">{tr('Bank transfer')}</h3>
          <Row label={tr('Bank')} value={bank.bankName} />
          <Row label={tr('Account name')} value={bank.accountName} />
          <Row label="IBAN" value={groupIban(bank.iban)} copy={bank.iban} mono />
        </section>
      )}
      <section className={box}>
        <Row label={tr('Reference (add as note)')} value={info.reference} copy={info.reference} mono />
      </section>
    </div>
  );
}
