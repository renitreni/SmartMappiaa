// ---------------------------------------------------------------------
// What a driver has earned, what they have been paid, and what is left.
//
//   owed     = prepaid jobs - payouts already recorded
//   cashOwed = cash the driver holds that belongs to SmartMappia
//   balance  = owed - cashOwed   (above zero: pay the driver)
//
// Nothing here moves money. A person sends the transfer and then records it.
// ---------------------------------------------------------------------
const database = require('./database/pool');
const repository = require('../repositories/driverPayRepository');
const { round2 } = require('./money');
const { paging } = require('./paging');
const { deliveryPhotoUrls } = require('./storage');
const { savedTrip } = require('./tripDistance');

const OFFSET_NOTE = 'Deducted from payout';
const METHODS = ['bank_transfer', 'stcpay', 'cash'];
const JOB_KINDS = ['ride', 'food', 'shop'];

function summarize(totals, cash) {
  const t = totals || { prepaid: 0, kept: 0, paid: 0, offset: 0 };
  const owed = round2(t.prepaid - t.paid - t.offset);
  const cashOwed = round2(Number(cash) || 0);
  return {
    earned: round2(t.prepaid + t.kept),
    keptFromCash: round2(t.kept),
    paid: round2(t.paid),
    owed,
    cashOwed,
    balance: round2(owed - cashOwed),
  };
}

async function driverSummary(driverId, cashOwed) {
  const totals = await repository.totals(database, driverId);
  return summarize(totals.get(driverId), cashOwed);
}

// The totals, and one page of the driver's jobs or payments, newest first.
// `kind` keeps only ride, food or shop jobs. Payments cover all kinds at once.
async function driverRecord(driverId, cashOwed, { list = 'jobs', page = 1, kind } = {}) {
  const payments = list === 'payments';
  const only = JOB_KINDS.includes(kind) ? kind : null;
  const jobTotals = payments ? [] : (await repository.jobTotals(driverId)).map((row) => ({
    kind: row.kind, total: Number(row.total), earned: round2(Number(row.earned)),
  }));
  const total = payments
    ? await repository.countPayments(driverId, OFFSET_NOTE)
    : jobTotals.reduce((sum, row) => sum + (!only || row.kind === only ? row.total : 0), 0);
  const { pagination, ...range } = paging(page, total);
  const [summary, rows] = await Promise.all([
    driverSummary(driverId, cashOwed),
    payments ? repository.payments(driverId, OFFSET_NOTE, range) : repository.jobs(driverId, only, range),
  ]);
  const items = payments
    ? rows.map((p) => ({
      id: p.id,
      type: p.type,
      date: p.created_at,
      amount: round2(Number(p.amount)),
      cashOffset: round2(Number(p.cash_offset)),
      method: p.method,
      reference: p.reference,
      recordedBy: p.recorded_by,
    }))
    : rows.map((job) => ({
      code: job.code,
      kind: job.kind,
      title: job.title,
      date: job.done_at,
      earned: round2(Number(job.earned)),
      customerPaid: round2(Number(job.customer_paid)),
      cash: job.payment_method === 'cash',
    }));
  return { summary, list: payments ? 'payments' : 'jobs', kind: only, jobTotals, items, pagination };
}

// One finished job, or null. Every field is named here on purpose: the
// customer's phone number and the store's prices never reach the driver.
async function jobDetails(driverId, kind, code) {
  if (!JOB_KINDS.includes(kind)) return null;
  const job = await repository.jobDetails(driverId, kind, code);
  if (!job) return null;
  const place = (side) => ({
    address: job[`${side}_address`] || null,
    street: job[`${side}_street`] || null,
    building: job[`${side}_building`] || null,
  });
  const cash = job.payment_method === 'cash';
  return {
    code: job.code,
    kind,
    title: job.title,
    customerName: job.customer_name || null,
    pickup: { ...place('pickup'), terminal: job.airport_terminal || null },
    dropoff: place('dropoff'),
    distanceKm: job.distance_km == null ? null : Number(job.distance_km),
    trip: savedTrip(job),
    scheduledAt: job.pickup_datetime || null,
    acceptedAt: job.accepted_at || null,
    pickedUpAt: job.picked_up_at || null,
    doneAt: job.done_at,
    paymentMethod: job.payment_method,
    cash,
    customerPaid: round2(Number(job.customer_paid)),
    earned: round2(Number(job.earned)),
    cashToHandOver: cash ? round2(Number(job.cash_to_hand_over) || 0) : null,
    items: job.items.map((i) => ({ name: i.name, option: i.option || null, quantity: Number(i.quantity) })),
    photos: kind === 'ride' ? null : await deliveryPhotoUrls(job),
  };
}

async function listDriverBalances() {
  const [totals, drivers] = await Promise.all([repository.totals(), repository.driversWithCash()]);
  return drivers
    .map((d) => ({
      id: d.id, fullName: d.full_name, mobile: d.mobile_number,
      ...summarize(totals.get(d.id), d.cash_owed),
    }))
    .filter((d) => d.earned || d.paid || d.cashOwed)
    .sort((a, b) => b.balance - a.balance);
}

// Records money already sent to a driver. Cash they hold is taken off first,
// so `amount` can be at most the balance. The numbers are read again inside
// the transaction: two admins recording the same payout cannot both succeed.
async function recordPayout({ driverId, amount, method, reference = null, adminId = null }) {
  const sent = round2(amount);
  return database.transaction(async (client) => {
    const driver = await repository.lockDriver(client, driverId);
    if (!driver || driver.role !== 'driver') return { status: 404, error: 'Driver not found' };
    const totals = await repository.totals(client, driverId);
    const { owed, cashOwed, balance } = summarize(totals.get(driverId), driver.cash_owed);
    const offset = round2(Math.max(0, Math.min(owed, cashOwed)));
    if (owed <= 0) return { status: 409, error: 'This driver has nothing waiting to be paid' };
    if (sent > Math.max(0, balance)) {
      return {
        status: 409,
        error: balance > 0
          ? `This is more than the SAR ${balance.toFixed(2)} this driver is owed`
          : 'This driver holds more cash than they are owed, so there is nothing to send',
      };
    }
    if (sent + offset <= 0) return { status: 400, error: 'Enter the amount you sent' };

    await repository.insertPayout(client, { driverId, amount: sent, offset, method, reference, adminId });
    if (offset > 0) {
      await repository.reduceCashOwed(client, {
        driverId, amount: offset, after: round2(cashOwed - offset), note: OFFSET_NOTE, adminId,
      });
    }
    return { status: 201, offset };
  });
}

module.exports = {
  METHODS, OFFSET_NOTE, summarize, driverSummary, driverRecord, jobDetails, listDriverBalances, recordPayout,
};
