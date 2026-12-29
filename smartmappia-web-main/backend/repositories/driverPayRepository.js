'use strict';

const database = require('../lib/database/pool');

// A driver earns their ride share (ledger_entries.driver_net) or their share
// of a delivery fee (orders.driver_fee). Both are snapshots taken when the job
// was made, so a later price change never rewrites a past job.
// Rows written while payments were auto-approved for testing are not money.
const RIDES = `public.ledger_entries l JOIN public.bookings b ON b.id=l.booking_id
  WHERE l.driver_id IS NOT NULL AND l.payout_status<>'simulated_test'`;
const deliveries = (orders, jobs) => `public.${jobs} d JOIN public.${orders} o ON o.id=d.order_id
  LEFT JOIN public.merchants m ON m.id=o.merchant_id
  WHERE d.driver_id IS NOT NULL AND o.status='delivered'`;
const FOOD = deliveries('orders', 'deliveries');
const SHOP = deliveries('shop_orders', 'shop_deliveries');

// Totals per driver. Cash jobs are left out of `prepaid`: the driver already
// took their share out of the cash. Pass a driverId for one driver.
async function totals(client = database, driverId = null) {
  const values = driverId ? [driverId] : [];
  const only = (column) => (driverId ? ` AND ${column}=$1` : '');
  const sum = async (sql) => (await client.query(sql, values)).rows;
  const byDriver = new Map();
  const add = (rows, key) => {
    for (const row of rows) {
      const entry = byDriver.get(row.driver_id) || { prepaid: 0, kept: 0, paid: 0, offset: 0 };
      entry[key] += Number(row.total) || 0;
      byDriver.set(row.driver_id, entry);
    }
  };
  for (const [key, test] of [['prepaid', "<>'cash'"], ['kept', "='cash'"]]) {
    add(await sum(`SELECT l.driver_id,sum(l.driver_net) AS total FROM ${RIDES}
      AND b.payment_method${test}${only('l.driver_id')} GROUP BY l.driver_id`), key);
    for (const source of [FOOD, SHOP]) {
      add(await sum(`SELECT d.driver_id,sum(o.driver_fee) AS total FROM ${source}
        AND o.payment_method${test}${only('d.driver_id')} GROUP BY d.driver_id`), key);
    }
  }
  for (const [key, column] of [['paid', 'amount'], ['offset', 'cash_offset']]) {
    add(await sum(`SELECT driver_id,sum(${column}) AS total FROM public.driver_payouts
      WHERE driver_id IS NOT NULL${only('driver_id')} GROUP BY driver_id`), key);
  }
  return byDriver;
}

async function jobs(driverId, limit) {
  const values = [driverId, limit];
  const delivery = (kind, source) => database.query(
    `SELECT o.order_code AS code,m.name AS title,coalesce(o.delivered_at,o.created_at) AS done_at,
            o.driver_fee AS earned,o.payment_method,o.total AS customer_paid
       FROM ${source} AND d.driver_id=$1 ORDER BY done_at DESC LIMIT $2`, values,
  ).then(({ rows }) => rows.map((row) => ({ ...row, kind })));
  const rides = database.query(
    `SELECT b.booking_code AS code,b.trip_type AS title,l.created_at AS done_at,l.driver_net AS earned,
            b.payment_method,coalesce(b.total_amount,b.fare_amount) AS customer_paid
       FROM ${RIDES} AND l.driver_id=$1 ORDER BY done_at DESC LIMIT $2`, values,
  ).then(({ rows }) => rows.map((row) => ({ ...row, kind: 'ride' })));
  return (await Promise.all([rides, delivery('food', FOOD), delivery('shop', SHOP)])).flat();
}

async function payouts(driverId, limit) {
  const { rows } = await database.query(
    `SELECT id,amount,cash_offset,method,reference,created_at FROM public.driver_payouts
      WHERE driver_id=$1 ORDER BY created_at DESC LIMIT $2`, [driverId, limit]);
  return rows;
}

async function settlements(driverId, exceptNote, limit) {
  const { rows } = await database.query(
    `SELECT id,amount,note,created_at FROM public.driver_cash_ledger
      WHERE driver_id=$1 AND type='settlement' AND (note IS NULL OR note<>$2)
      ORDER BY created_at DESC LIMIT $3`, [driverId, exceptNote, limit]);
  return rows;
}

async function driversWithCash() {
  const { rows } = await database.query(
    "SELECT id,full_name,mobile_number,cash_owed FROM public.profiles WHERE role='driver'");
  return rows;
}

async function lockDriver(client, driverId) {
  const { rows } = await client.query(
    'SELECT id,role,cash_owed FROM public.profiles WHERE id=$1 FOR UPDATE', [driverId]);
  return rows[0] || null;
}

async function insertPayout(client, { driverId, amount, offset, method, reference, adminId }) {
  await client.query(
    `INSERT INTO public.driver_payouts(driver_id,amount,cash_offset,method,reference,created_by)
     VALUES ($1,$2,$3,$4,$5,$6)`, [driverId, amount, offset, method, reference, adminId]);
}

async function reduceCashOwed(client, { driverId, amount, after, note, adminId }) {
  await client.query('UPDATE public.profiles SET cash_owed=$2,updated_at=now() WHERE id=$1', [driverId, after]);
  await client.query(
    `INSERT INTO public.driver_cash_ledger(driver_id,type,amount,balance_after,note,created_by)
     VALUES ($1,'settlement',$2,$3,$4,$5)`, [driverId, amount, after, note, adminId]);
}

module.exports = {
  totals, jobs, payouts, settlements, driversWithCash, lockDriver, insertPayout, reduceCashOwed,
};
