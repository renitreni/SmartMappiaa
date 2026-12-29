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

const OFFSET_NOTE = 'Deducted from payout';
const METHODS = ['bank_transfer', 'stcpay', 'cash'];
const LIST_LIMIT = 100;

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

async function driverRecord(driverId, cashOwed) {
  const [totals, jobs, payouts, settlements] = await Promise.all([
    repository.totals(database, driverId),
    repository.jobs(driverId, LIST_LIMIT),
    repository.payouts(driverId, LIST_LIMIT),
    repository.settlements(driverId, OFFSET_NOTE, LIST_LIMIT),
  ]);
  const newest = (a, b) => new Date(b.date) - new Date(a.date);
  return {
    summary: summarize(totals.get(driverId), cashOwed),
    jobs: jobs.map((job) => ({
      code: job.code,
      kind: job.kind,
      title: job.title,
      date: job.done_at,
      earned: round2(Number(job.earned)),
      customerPaid: round2(Number(job.customer_paid)),
      cash: job.payment_method === 'cash',
    })).sort(newest).slice(0, LIST_LIMIT),
    payments: [
      ...payouts.map((p) => ({
        id: p.id, type: 'payout', date: p.created_at, amount: round2(Number(p.amount)),
        cashOffset: round2(Number(p.cash_offset)), method: p.method, reference: p.reference,
      })),
      ...settlements.map((s) => ({
        id: s.id, type: 'cash_returned', date: s.created_at, amount: round2(Number(s.amount)),
        cashOffset: 0, method: 'cash', reference: s.note,
      })),
    ].sort(newest),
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

module.exports = { METHODS, OFFSET_NOTE, summarize, driverRecord, listDriverBalances, recordPayout };
