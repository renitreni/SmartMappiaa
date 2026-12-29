// ---------------------------------------------------------------------
// A driver's money record: totals, finished jobs and payments.
// Used on the driver's own page and in the admin's driver list. Jobs and
// payments come a page at a time; tapping one opens its details.
// ---------------------------------------------------------------------
import { useCallback, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { fmtSAR } from '../lib/constants';
import { Card } from './ui';
import Pager from './Pager';
import { placeText, useDetails, when } from '../lib/records';
import { RecordDialog, Details, Loading, Photos } from './RecordDialog';

const KINDS = [['all', 'All'], ['food', 'Food Delivery'], ['ride', 'Pick & Drop']];
const METHOD = { bank_transfer: 'Bank transfer', stcpay: 'STC Pay', cash: 'Cash' };
const JOB_METHOD = { stcpay: 'STC Pay / bank transfer', stcpay_manual: 'STC Pay / bank transfer', tap: 'Card', cash: 'Cash' };
const time = (value) => (value ? when(value) : null);

function jobTitle(job) {
  if (job.kind !== 'ride') return job.title || 'Delivery';
  return job.title === 'airport_to_house' ? 'Airport to home ride' : 'Home to airport ride';
}

const paymentTitle = (payment, own) => {
  if (payment.type !== 'payout') return 'Cash handed to SmartMappia';
  return own ? 'Payment received' : 'Paid to driver';
};

function Row({ title, detail, code, amount, note, onOpen }) {
  return (
    <li>
      <button type="button" onClick={onOpen} aria-haspopup="dialog"
        className="w-full flex items-start justify-between gap-3 py-3 text-left cursor-pointer rounded-lg hover:bg-brand-surface">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-brand-dark">{title}</span>
          <span className="block text-xs text-brand-grey">{detail}</span>
          {code && <span className="block text-[11px] text-brand-grey font-mono break-all">{code}</span>}
        </span>
        <span className="text-right shrink-0">
          <span className="block text-sm font-extrabold text-brand-dark tabular-nums">{amount}</span>
          {note && <span className="block text-[11px] text-brand-grey">{note}</span>}
        </span>
        <ChevronRight className="w-4 h-4 mt-0.5 text-brand-grey shrink-0" aria-hidden="true" />
      </button>
    </li>
  );
}

function JobDetails({ job, loadJob, own }) {
  // One request per opened job, however often the page behind it re-renders.
  const [fetchJob] = useState(() => loadJob);
  const load = useCallback(() => fetchJob(job.kind, job.code), [fetchJob, job.kind, job.code]);
  const { data, error, retry } = useDetails(load);
  if (!data) return <Loading error={error} retry={retry} />;
  return (
    <>
      <Details title="Money" rows={[
        ['Customer paid with', JOB_METHOD[data.paymentMethod] || data.paymentMethod],
        ['Cash collected', data.cash ? fmtSAR(data.customerPaid) : null],
        [own ? 'To hand to SmartMappia' : 'To hand over', data.cash ? fmtSAR(data.cashToHandOver) : null],
        [own ? 'You earned' : 'Driver earned', fmtSAR(data.earned), true],
      ]} />
      <Details title={data.kind === 'ride' ? 'Trip' : 'Delivery'} rows={[
        ['Customer', data.customerName],
        ['From', placeText(data.pickup)],
        ['To', placeText(data.dropoff)],
        ['Distance', data.distanceKm > 0 ? `${data.distanceKm.toFixed(1)} km` : null],
        ['Pickup time', time(data.scheduledAt)],
        ['Order accepted', time(data.acceptedAt)],
        ['Picked up', time(data.pickedUpAt)],
        [data.kind === 'ride' ? 'Finished' : 'Delivered', time(data.doneAt)],
      ]} />
      <Details title="Items" items rows={data.items.map((i) => [
        i.option ? `${i.name} (${i.option})` : i.name, `× ${i.quantity}`,
      ])} />
      <Photos photos={data.photos} />
    </>
  );
}

function PaymentDetails({ payment, own }) {
  const payout = payment.type === 'payout';
  return (
    <Details rows={[
      [payout ? (own ? 'Amount received' : 'Amount sent') : 'Cash handed over', fmtSAR(payment.amount), true],
      ['Held cash deducted', payment.cashOffset > 0 ? fmtSAR(payment.cashOffset) : null],
      ['Earnings settled', payout ? fmtSAR(payment.amount + payment.cashOffset) : null],
      ['Method', METHOD[payment.method]],
      ['Reference', payment.reference],
      ['Date', when(payment.date)],
      ['Recorded by', payment.recordedBy],
    ]} />
  );
}

// loadPage({ list, kind, page }) and loadJob(kind, code) decide whose record this is.
export default function DriverRecord({ loadPage, loadJob, own = false }) {
  const [fetchPage] = useState(() => loadPage);
  const [{ tab, kind, page }, setView] = useState({ tab: 'jobs', kind: 'all', page: 1 });
  const load = useCallback(() => fetchPage({ list: tab, kind, page }), [fetchPage, tab, kind, page]);
  const { data, error, loading, retry } = useDetails(load);
  const top = useRef(null);
  const [open, setOpen] = useState(null); // { job } or { payment }
  const close = () => setOpen(null);

  function turnTo(next) {
    setView({ tab, kind, page: next });
    top.current?.scrollIntoView({ block: 'start' });
  }

  if (!data) return <Loading error={error} retry={retry} />;
  const { summary, pagination } = data;
  const due = summary.balance >= 0;
  // While the other tab loads, its rows are not here yet.
  const items = data.list === tab ? data.items : null;
  const add = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);
  const allJobs = add(data.jobTotals, 'total');
  const chosen = data.jobTotals.filter((k) => kind === 'all' || k.kind === kind);
  const count = add(chosen, 'total');
  // Shop only appears for a driver who has delivered for one.
  const kinds = data.jobTotals.some((k) => k.kind === 'shop') ? [...KINDS, ['shop', 'Shop']] : KINDS;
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

      <div ref={top} className="sm-seg scroll-mt-20" role="group" aria-label="Records">
        {[['jobs', 'Jobs'], ['payments', 'Payments']].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setView({ tab: id, kind: 'all', page: 1 })}
            className={`cursor-pointer ${tab === id ? 'is-on' : ''}`}>
            {label}
          </button>
        ))}
      </div>

      {items && tab === 'jobs' && allJobs > 0 && (
        <div className="space-y-2">
          <div className="sm-seg" role="group" aria-label="Service">
            {kinds.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={kind === id}
                onClick={() => setView({ tab, kind: id, page: 1 })}
                className={`cursor-pointer ${kind === id ? 'is-on' : ''}`}>
                {label}
              </button>
            ))}
          </div>
          <p className="flex justify-between gap-3 px-1 text-sm text-brand-grey tabular-nums">
            {count} {count === 1 ? 'job' : 'jobs'}
            <span className="font-extrabold text-brand-dark">{fmtSAR(add(chosen, 'earned'))} earned</span>
          </p>
        </div>
      )}

      <Card className={`px-4 py-1 transition-opacity ${loading ? 'opacity-60' : ''}`}>
        {!items ? <Loading /> : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-brand-grey">
            {tab === 'jobs' ? (allJobs > 0 ? 'No finished jobs for this service.' : 'No finished jobs yet.') : 'No payments recorded yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-brand-border">
            {tab === 'jobs' && items.map((job) => (
              <Row key={`${job.kind}-${job.code}`} title={jobTitle(job)} detail={when(job.date)} code={job.code}
                amount={fmtSAR(job.earned)}
                note={job.cash ? `Cash, collected ${fmtSAR(job.customerPaid)}` : 'Paid by transfer'}
                onOpen={() => setOpen({ job })} />
            ))}
            {tab === 'payments' && items.map((p) => (
              <Row key={p.id}
                title={paymentTitle(p, own)}
                detail={[METHOD[p.method], when(p.date)].join(' · ')}
                code={p.reference}
                amount={fmtSAR(p.amount)}
                note={p.cashOffset > 0 ? `${fmtSAR(p.cashOffset)} cash deducted` : null}
                onOpen={() => setOpen({ payment: p })} />
            ))}
          </ul>
        )}
      </Card>
      {items && <Pager pagination={pagination} onPage={turnTo} busy={loading} />}

      {open?.job && (
        <RecordDialog title={jobTitle(open.job)} code={open.job.code} onClose={close}>
          <JobDetails job={open.job} loadJob={loadJob} own={own} />
        </RecordDialog>
      )}
      {open?.payment && (
        <RecordDialog title={paymentTitle(open.payment, own)} onClose={close}>
          <PaymentDetails payment={open.payment} own={own} />
        </RecordDialog>
      )}
    </div>
  );
}
