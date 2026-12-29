'use strict';

const database = require('../lib/database/pool');
const bookingsRepository = require('./bookingsRepository');

// A customer's food orders and rides as one list, newest first.
const SOURCES = {
  food: `SELECT 'food' AS service,order_code AS code,CAST(status AS text) AS status,
      coalesce(delivered_at,created_at) AS happened_at FROM public.orders WHERE customer_id=$1`,
  ride: `SELECT 'ride' AS service,booking_code AS code,CAST(booking_status AS text) AS status,
      coalesce(pickup_datetime,created_at) AS happened_at FROM public.bookings WHERE user_id=$1`,
};
const ALL = `(${SOURCES.food} UNION ALL ${SOURCES.ride}) t`;

async function counts(userId) {
  const { rows } = await database.query(
    `SELECT service,status,count(*) AS total FROM ${ALL} GROUP BY service,status`, [userId]);
  return rows.map((row) => ({ ...row, total: Number(row.total) }));
}

async function page(userId, { service, status, limit, offset }) {
  const values = [userId, limit, offset];
  if (status) values.push(status);
  const source = SOURCES[service] ? `(${SOURCES[service]}) t` : ALL;
  const { rows } = await database.query(
    `SELECT service,code FROM ${source}${status ? ' WHERE status=$4' : ''}
      ORDER BY happened_at DESC,code DESC LIMIT $2 OFFSET $3`, values);
  const codes = (kind) => rows.filter((row) => row.service === kind).map((row) => row.code);
  const [orders, bookings] = await Promise.all([
    ordersByCode(userId, codes('food')), bookingsRepository.listByCode(userId, codes('ride'))]);
  const found = new Map([
    ...orders.map((order) => [order.order_code, order]),
    ...bookings.map((booking) => [booking.booking_code, booking]),
  ]);
  return rows.map(({ service: kind, code }) => ({ service: kind, record: found.get(code) }))
    .filter((row) => row.record);
}

async function ordersByCode(userId, codes) {
  if (codes.length === 0) return [];
  const { rows } = await database.query(
    `SELECT o.order_code,o.status,o.payment_status,o.payment_method,o.total,o.created_at,o.delivered_at,
            m.name AS merchant_name
       FROM public.orders o LEFT JOIN public.merchants m ON m.id=o.merchant_id
      WHERE o.customer_id=$1 AND o.order_code IN (${codes.map((_, i) => `$${i + 2}`).join(',')})`,
    [userId, ...codes]);
  return rows;
}

module.exports = { counts, page };
