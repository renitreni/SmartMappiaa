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
import { tr } from '../../lib/i18n.js';

const KINDS = [['all', tr('All')], ['food', tr('Food Delivery')], ['ride', tr('Pick & Drop')]];
const METHOD = { bank_transfer: tr('Bank transfer'), stcpay: tr('STC Pay'), cash: tr('Cash') };
const JOB_METHOD = { stcpay: tr('STC Pay / bank transfer'), stcpay_manual: tr('STC Pay / bank transfer'), tap: tr('Card'), cash: tr('Cash') };
const time = (value) => (value ? when(value) : null);

function jobTitle(job) {
  if (job.kind !== 'ride') return job.title || tr('Delivery');
  return job.title === 'airport_to_house' ? tr('Airport to home ride') : tr('Home to airport ride');
}

const paymentTitle = (payment, own) => {
  if (payment.type !== 'payout') return tr('Cash handed to SmartMappia');
  return own ? tr('Payment received') : tr('Paid to driver');
};

function Row({ title, detail, code, amount, note, onOpen }) {
  return (
    <li>
      <button type="button" onClick={onOpen} aria-haspopup="dialog"
        className="w-full flex items-start justify-between gap-3 py-3 text-start cursor-pointer rounded-lg hover:bg-brand-surface">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-brand-dark">{title}</span>
          <span className="block text-xs text-brand-grey">{detail}</span>
          {code && <span className="block text-[11px] text-brand-grey font-mono break-all">{code}</span>}
        </span>
        <span className="text-end shrink-0">
          <span className="block text-sm font-extrabold text-brand-dark tabular-nums">{amount}</span>
          {note && <span className="block text-[11px] text-brand-grey">{note}</span>}
        </span>
        <ChevronRight className="w-4 h-4 mt-0.5 text-brand-grey shrink-0" aria-hidden="true" />
      </button>
    </li>
  );
}

// The km the driver was shown when they took the job. Jobs from before that was
// kept only have the straight-line distance between the two places.
function distanceRows({ trip, distanceKm }) {
  const km = (value, about) => (value == null ? null
    : tr(about ? 'about {value} km' : '{value} km', { value: value.toFixed(1) }));
  if (!trip) return [[tr('Distance'), distanceKm > 0 ? km(distanceKm) : null]];
  return [
    [tr('To pickup'), km(trip.toPickupKm, trip.approximate)],
    [tr('Pickup to drop-off'), km(trip.tripKm, trip.approximate)],
    [tr('Total distance'), km(trip.totalKm, trip.approximate)],
  ];
}

function JobDetails({ job, loadJob, own }) {
  // One request per opened job, however often the page behind it re-renders.
  const [fetchJob] = useState(() => loadJob);
  const load = useCallback(() => fetchJob(job.kind, job.code), [fetchJob, job.kind, job.code]);
  const { data, error, retry } = useDetails(load);
  if (!data) return <Loading error={error} retry={retry} />;
  return (
    <>
      <Details title={tr('Money')} rows={[
        [tr('Customer paid with'), JOB_METHOD[data.paymentMethod] || data.paymentMethod],
        [tr('Cash collected'), data.cash ? fmtSAR(data.customerPaid) : null],
        [own ? tr('To hand to SmartMappia') : tr('To hand over'), data.cash ? fmtSAR(data.cashToHandOver) : null],
        [own ? tr('You earned') : tr('Driver earned'), fmtSAR(data.earned), true],
      ]} />
      <Details title={data.kind === 'ride' ? tr('Trip') : tr('Delivery')} rows={[
        [tr('Customer'), data.customerName],
        [tr('From'), placeText(data.pickup)],
        [tr('To'), placeText(data.dropoff)],
        ...distanceRows(data),
        [tr('Pickup time'), time(data.scheduledAt)],
        [tr('Order accepted'), time(data.acceptedAt)],
        [tr('Picked up'), time(data.pickedUpAt)],
        [data.kind === 'ride' ? tr('Finished') : tr('Delivered'), time(data.doneAt)],
      ]} />
      <Details title={tr('Items')} items rows={data.items.map((i) => [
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
      [payout ? (own ? tr('Amount received') : tr('Amount sent')) : tr('Cash handed over'), fmtSAR(payment.amount), true],
      [tr('Held cash deducted'), payment.cashOffset > 0 ? fmtSAR(payment.cashOffset) : null],
      [tr('Earnings settled'), payout ? fmtSAR(payment.amount + payment.cashOffset) : null],
      [tr('Method'), METHOD[payment.method]],
      [tr('Reference'), payment.reference],
      [tr('Date'), when(payment.date)],
      [tr('Recorded by'), payment.recordedBy],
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
  const kinds = data.jobTotals.some((k) => k.kind === 'shop') ? [...KINDS, ['shop', tr('Shop')]] : KINDS;
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <p className="text-xs font-bold text-brand-grey">
          {due ? (own ? tr('SmartMappia owes you') : tr('To pay this driver'))
            : (own ? tr('You owe SmartMappia') : tr('This driver owes SmartMappia'))}
        </p>
        <p className="text-3xl font-extrabold text-brand-orange-deep tabular-nums">
          {fmtSAR(Math.abs(summary.balance))}
        </p>
        <dl className="mt-3 pt-3 border-t border-brand-border space-y-1.5 text-sm">
          {[
            [tr('Total earned'), summary.earned],
            [tr('Kept from cash jobs'), summary.keptFromCash],
            [tr('Already paid out'), summary.paid],
            [tr('Cash to hand over'), summary.cashOwed],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-brand-grey">{label}</dt>
              <dd className="font-bold text-brand-dark tabular-nums">{fmtSAR(value)}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div ref={top} className="sm-seg scroll-mt-20" role="group" aria-label={tr('Records')}>
        {[['jobs', tr('Jobs')], ['payments', tr('Payments')]].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setView({ tab: id, kind: 'all', page: 1 })}
            className={`cursor-pointer ${tab === id ? 'is-on' : ''}`}>
            {label}
          </button>
        ))}
      </div>

      {items && tab === 'jobs' && allJobs > 0 && (
        <div className="space-y-2">
          <div className="sm-seg" role="group" aria-label={tr('Service')}>
            {kinds.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={kind === id}
                onClick={() => setView({ tab, kind: id, page: 1 })}
                className={`cursor-pointer ${kind === id ? 'is-on' : ''}`}>
                {label}
              </button>
            ))}
          </div>
          <p className="flex justify-between gap-3 px-1 text-sm text-brand-grey tabular-nums">
            {count} {count === 1 ? tr('job') : tr('jobs')}
            <span className="font-extrabold text-brand-dark">{tr('{chosen} earned', { chosen: fmtSAR(add(chosen, 'earned')) })}</span>
          </p>
        </div>
      )}

      <Card className={`px-4 py-1 transition-opacity ${loading ? 'opacity-60' : ''}`}>
        {!items ? <Loading /> : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-brand-grey">
            {tab === 'jobs' ? (allJobs > 0 ? tr('No finished jobs for this service.') : tr('No finished jobs yet.')) : tr('No payments recorded yet.')}
          </p>
        ) : (
          <ul className="divide-y divide-brand-border">
            {tab === 'jobs' && items.map((job) => (
              <Row key={`${job.kind}-${job.code}`} title={jobTitle(job)} detail={when(job.date)} code={job.code}
                amount={fmtSAR(job.earned)}
                note={job.cash ? tr('Cash, collected {customerPaid}', { customerPaid: fmtSAR(job.customerPaid) }) : tr('Paid by transfer')}
                onOpen={() => setOpen({ job })} />
            ))}
            {tab === 'payments' && items.map((p) => (
              <Row key={p.id}
                title={paymentTitle(p, own)}
                detail={[METHOD[p.method], when(p.date)].join(' · ')}
                code={p.reference}
                amount={fmtSAR(p.amount)}
                note={p.cashOffset > 0 ? tr('{cashOffset} cash deducted', { cashOffset: fmtSAR(p.cashOffset) }) : null}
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
