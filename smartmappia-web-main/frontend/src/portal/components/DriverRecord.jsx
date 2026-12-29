// ---------------------------------------------------------------------
// A driver's money record: totals, finished jobs and payments.
// Used on the driver's own page and in the admin's driver list.
// ---------------------------------------------------------------------
import { useState } from 'react';
import { fmtSAR } from '../lib/constants';
import { Card } from './ui';

const METHOD = { bank_transfer: 'Bank transfer', stcpay: 'STC Pay', cash: 'Cash' };
const when = (date) => new Date(date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

function jobTitle(job) {
  if (job.kind !== 'ride') return job.title || 'Delivery';
  return job.title === 'airport_to_house' ? 'Airport to home ride' : 'Home to airport ride';
}

function Row({ title, detail, code, amount, note }) {
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-bold text-brand-dark">{title}</p>
        <p className="text-xs text-brand-grey">{detail}</p>
        {code && <p className="text-[11px] text-brand-grey font-mono break-all">{code}</p>}
      </div>
      <div className="text-right shrink-0">
        <p className="text-sm font-extrabold text-brand-dark tabular-nums">{amount}</p>
        {note && <p className="text-[11px] text-brand-grey">{note}</p>}
      </div>
    </li>
  );
}

export default function DriverRecord({ record, own = false }) {
  const [tab, setTab] = useState('jobs');
  const { summary, jobs, payments } = record;
  const due = summary.balance >= 0;
  const list = tab === 'jobs' ? jobs : payments;
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <p className="text-xs font-bold text-brand-grey">
          {due ? (own ? 'SmartMappia owes you' : 'To pay this driver')
            : (own ? 'You owe SmartMappia' : 'This driver owes SmartMappia')}
        </p>
        <p className="text-3xl font-extrabold text-brand-orange-deep tabular-nums">
          {fmtSAR(Math.abs(summary.balance))}
        </p>
        <dl className="mt-3 pt-3 border-t border-brand-border space-y-1.5 text-sm">
          {[
            ['Total earned', summary.earned],
            ['Kept from cash jobs', summary.keptFromCash],
            ['Already paid out', summary.paid],
            ['Cash to hand over', summary.cashOwed],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-brand-grey">{label}</dt>
              <dd className="font-bold text-brand-dark tabular-nums">{fmtSAR(value)}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="sm-seg" role="group" aria-label="Records">
        {[['jobs', 'Jobs'], ['payments', 'Payments']].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}
            className={`cursor-pointer ${tab === id ? 'is-on' : ''}`}>
            {label}
          </button>
        ))}
      </div>

      <Card className="px-4 py-1">
        {list.length === 0 ? (
          <p className="py-8 text-center text-sm text-brand-grey">
            {tab === 'jobs' ? 'No finished jobs yet.' : 'No payments recorded yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-brand-border">
            {tab === 'jobs' && jobs.map((job) => (
              <Row key={`${job.kind}-${job.code}`} title={jobTitle(job)} detail={when(job.date)} code={job.code}
                amount={fmtSAR(job.earned)}
                note={job.cash ? `Cash, collected ${fmtSAR(job.customerPaid)}` : 'Paid by transfer'} />
            ))}
            {tab === 'payments' && payments.map((p) => (
              <Row key={p.id}
                title={p.type === 'payout' ? 'Paid to driver' : 'Cash handed to SmartMappia'}
                detail={[METHOD[p.method], when(p.date)].join(' · ')}
                code={p.reference}
                amount={fmtSAR(p.amount)}
                note={p.cashOffset > 0 ? `${fmtSAR(p.cashOffset)} cash deducted` : null} />
            ))}
          </ul>
        )}
      </Card>
      {list.length >= 100 && <p className="text-xs text-center text-brand-grey">Showing the latest 100.</p>}
    </div>
  );
}
