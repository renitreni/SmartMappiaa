require('./helpers/pureEnv');
process.env.SQLITE_PATH = ':memory:';
process.env.SQLITE_DRIVER = 'node';

const test = require('node:test');
const assert = require('node:assert/strict');
const database = require('../lib/database/pool');
const { migrateSqlite } = require('../lib/database/sqliteMigrate');
const { priceOrder } = require('../lib/foodMoney');
const { round2, checkedTotal, checkedLine } = require('../lib/money');

migrateSqlite(database.sqlite);
database.sqlite.raw().exec('PRAGMA foreign_keys = OFF');

const insert = (p, total) => database.query(
  `INSERT INTO public.orders(customer_id,merchant_id,subtotal,delivery_fee,vat_amount,vat_rate,total,delivery_address)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,total`,
  ['c', 'm', p.subtotal, p.deliveryFee, p.vatAmount, p.vatRate, total, 'x'],
);

test('every order amount passes the exact total check and reads back at 2 decimals', async () => {
  let tricky = 0;
  await database.transaction(async () => {
    for (let price = 513; price < 6000; price += 3) {
      for (const distanceKm of [null, 16.3, 21.47]) {
        const p = priceOrder({ items: [{ name: 'x', unitPrice: price, quantity: 1, itemType: 'meal_package' }], distanceKm });
        const exact = checkedTotal(p.subtotal, p.deliveryFee, p.vatAmount);
        if (exact !== p.total) tricky += 1;
        const { rows } = await insert(p, exact);
        assert.equal(rows[0].total, p.total);
      }
    }
  });
  assert.ok(tricky > 100, 'the sample must include totals that used to be refused');
});

test('line totals with centavos pass their check, and read back at 2 decimals', async () => {
  const { rows } = await database.query(
    `INSERT INTO public.order_items(order_id,name_snapshot,unit_price,quantity,line_total,margin_per_item,margin_total)
     VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING line_total,margin_total`,
    ['o', 'x', 99.35, 3, checkedLine(99.35, 3), 10.1, checkedLine(10.1, 3)],
  );
  assert.deepEqual({ ...rows[0] }, { line_total: round2(99.35 * 3), margin_total: 30.3 });
});

test('a wrong total is still refused', async () => {
  await assert.rejects(insert({ subtotal: 600, deliveryFee: 171, vatAmount: 72, vatRate: 0.12 }, 842), /CHECK/);
});
