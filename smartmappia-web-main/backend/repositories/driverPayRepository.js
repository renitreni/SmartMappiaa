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

// Every finished job of one driver, whatever the service.
const delivered = (kind, source) => `SELECT '${kind}' AS kind,o.order_code AS code,m.name AS title,
    coalesce(o.delivered_at,o.created_at) AS done_at,o.driver_fee AS earned,
    CAST(o.payment_method AS text) AS payment_method,o.total AS customer_paid
  FROM ${source} AND d.driver_id=$1`;
const JOBS = `(SELECT 'ride' AS kind,b.booking_code AS code,CAST(b.trip_type AS text) AS title,
    l.created_at AS done_at,l.driver_net AS earned,
    CAST(b.payment_method AS text) AS payment_method,coalesce(b.total_amount,b.fare_amount) AS customer_paid
  FROM ${RIDES} AND l.driver_id=$1
  UNION ALL ${delivered('food', FOOD)} UNION ALL ${delivered('shop', SHOP)}) t`;

// Payouts, and cash the driver handed over. Cash that was deducted from a
// payout ($2 is its note) is part of that payout, not a payment of its own.
const RECORDED_BY = '(SELECT p.full_name FROM public.profiles p WHERE p.id=r.created_by) AS recorded_by';
const PAYMENTS = `(SELECT r.id,'payout' AS type,r.amount,r.cash_offset,CAST(r.method AS text) AS method,
    r.reference,r.created_at,${RECORDED_BY}
  FROM public.driver_payouts r WHERE r.driver_id=$1
  UNION ALL SELECT r.id,'cash_returned' AS type,r.amount,0 AS cash_offset,'cash' AS method,
    r.note AS reference,r.created_at,${RECORDED_BY}
  FROM public.driver_cash_ledger r
  WHERE r.driver_id=$1 AND r.type='settlement' AND (r.note IS NULL OR r.note<>$2)) t`;

// How many jobs of each kind, and what they earned.
async function jobTotals(driverId) {
  const { rows } = await database.query(
    `SELECT kind,count(*) AS total,sum(earned) AS earned FROM ${JOBS} GROUP BY kind`, [driverId]);
  return rows;
}

async function countPayments(driverId, offsetNote) {
  const { rows } = await database.query(
    `SELECT count(*) AS total FROM ${PAYMENTS}`, [driverId, offsetNote]);
  return Number(rows[0].total);
}

async function jobs(driverId, kind, { limit, offset }) {
  const values = [driverId, limit, offset];
  if (kind) values.push(kind);
  const { rows } = await database.query(
    `SELECT * FROM ${JOBS}${kind ? ' WHERE kind=$4' : ''}
      ORDER BY done_at DESC,code DESC LIMIT $2 OFFSET $3`, values);
  return rows;
}

async function payments(driverId, offsetNote, { limit, offset }) {
  const { rows } = await database.query(
    `SELECT * FROM ${PAYMENTS} ORDER BY created_at DESC,id DESC LIMIT $3 OFFSET $4`,
    [driverId, offsetNote, limit, offset]);
  return rows;
}

// The km the driver was shown when they took the job ($1 is the driver).
const SAVED_KM = (kind, code) => ['to_pickup_km', 'trip_km', 'approximate'].map((column) =>
  `(SELECT jd.${column} FROM public.job_distances jd
    WHERE jd.kind='${kind}' AND jd.code=${code} AND jd.driver_id=$1) AS ${column === 'approximate' ? 'km_approximate' : column}`).join(',');

// One finished job of this driver. The same filters as the list, so a job that
// is not in the driver's list cannot be opened either.
async function jobDetails(driverId, kind, code) {
  const values = [driverId, code];
  const charged = (match) => `(SELECT sum(c.amount) FROM public.driver_cash_ledger c
    WHERE c.driver_id=$1 AND c.type='charge' AND ${match}) AS cash_to_hand_over`;
  if (kind === 'ride') {
    const { rows } = await database.query(
      `SELECT b.booking_code AS code,b.trip_type AS title,l.created_at AS done_at,l.driver_net AS earned,
              b.payment_method,coalesce(b.total_amount,b.fare_amount) AS customer_paid,b.distance_km,${SAVED_KM('ride', 'b.booking_code')},
              b.pickup_datetime,b.airport_terminal,
              coalesce(b.passenger_name,(SELECT p.full_name FROM public.profiles p WHERE p.id=b.user_id)) AS customer_name,
              b.pickup_address,b.pickup_street,b.pickup_building,
              b.dropoff_address,b.dropoff_street,b.dropoff_building,
              ${charged('c.booking_id=b.id')}
         FROM ${RIDES} AND l.driver_id=$1 AND b.booking_code=$2 LIMIT 1`, values);
    return rows[0] ? { ...rows[0], items: [] } : null;
  }
  const [source, itemTable, option] = kind === 'food'
    ? [FOOD, 'order_items', 'size_snapshot'] : [SHOP, 'shop_order_items', 'variant_label_snapshot'];
  const { rows } = await database.query(
    `SELECT o.id AS order_id,o.order_code AS code,m.name AS title,coalesce(o.delivered_at,o.created_at) AS done_at,
            o.driver_fee AS earned,o.payment_method,o.total AS customer_paid,o.distance_km,${SAVED_KM(kind, 'o.order_code')},
            o.accepted_at,d.picked_up_at,d.pickup_photo_path,d.delivery_photo_path,
            (SELECT p.full_name FROM public.profiles p WHERE p.id=o.customer_id) AS customer_name,
            m.address AS pickup_address,m.street AS pickup_street,m.building_number AS pickup_building,
            o.delivery_address AS dropoff_address,o.delivery_street AS dropoff_street,
            o.delivery_building AS dropoff_building,
            ${charged("c.note='Cash collected on ' || o.order_code")}
       FROM ${source} AND d.driver_id=$1 AND o.order_code=$2 LIMIT 1`, values);
  if (!rows[0]) return null;
  const items = await database.query(
    `SELECT name_snapshot AS name,${option} AS option,quantity FROM public.${itemTable}
      WHERE order_id=$1 ORDER BY created_at`, [rows[0].order_id]);
  return { ...rows[0], items: items.rows };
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
  totals, jobTotals, jobs, countPayments, payments, jobDetails, driversWithCash, lockDriver, insertPayout, reduceCashOwed,
};
