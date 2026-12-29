'use strict';

// Runs against a real SQLite file, because the live site uses one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let hasSqlite = true;
try { require('node:sqlite'); } catch { hasSqlite = false; }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-pay-'));
process.env.SQLITE_DRIVER = 'node';
process.env.SQLITE_PATH = path.join(dir, 'test.db');
process.env.APP_SIGNING_KEY = 'test-key-for-photo-links-only-0123456789';

test('driver pay records', { skip: !hasSqlite && 'needs Node 22 or later' }, async (t) => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/migrate.js')], { env: process.env, stdio: 'pipe' });
  const database = require('../lib/database/pool');
  const { recordPayout, driverRecord, listDriverBalances, jobDetails } = require('../lib/driverPay');
  t.after(async () => {
    await database.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const q = (sql, values) => database.query(sql, values);
  const person = async (id, role) => {
    await q('INSERT INTO public.app_users(id,email,password_hash) VALUES($1,$2,$3)', [id, `${id}@example.com`, 'x']);
    await q('INSERT INTO public.profiles(id,email,full_name,role) VALUES($1,$2,$1,$3)', [id, `${id}@example.com`, role]);
  };
  const cashOwed = async (id) => Number((await q('SELECT cash_owed FROM public.profiles WHERE id=$1', [id])).rows[0].cash_owed);
  const list = async (id, name, page, kind) => driverRecord(id, await cashOwed(id), { list: name, page, kind });
  const record = async (id) => {
    const [jobs, payments] = [await list(id, 'jobs'), await list(id, 'payments')];
    return { summary: jobs.summary, jobs: jobs.items, payments: payments.items };
  };
  const ride = async (n, driver, method, status = 'pending') => {
    await q(`INSERT INTO public.bookings(id,booking_code,trip_type,pickup_address,dropoff_address,pickup_datetime,
      fare_amount,vat_amount,total_amount,payment_method) VALUES($1,$2,'house_to_airport','a','b',now(),100,15,115,$3)`,
    [`b${n}`, `SM-${n}`, method]);
    await q(`INSERT INTO public.ledger_entries(booking_id,driver_id,gross_fare,platform_commission,manual_payment_fee,
      driver_gross,driver_net,platform_net,payout_status) VALUES($1,$2,100,20,0,100,80,20,$3)`, [`b${n}`, driver, status]);
  };
  const food = async (n, driver, status) => {
    await q(`INSERT INTO public.orders(id,order_code,customer_id,merchant_id,subtotal,delivery_fee,driver_fee,
      vat_amount,total,delivery_address,status,payment_status,payment_method)
      VALUES($1,$2,'cust','m1',100,10,9,15,125,'x',$3,'paid','stcpay')`, [`o${n}`, `FD-${n}`, status]);
    await q("INSERT INTO public.deliveries(order_id,driver_id,status,fee) VALUES($1,$2,'delivered',10)", [`o${n}`, driver]);
  };

  await person('cust', 'passenger');
  await person('admin', 'admin');
  await person('joel', 'driver');
  await person('other', 'driver');
  await q("INSERT INTO public.merchants(id,name) VALUES('m1','Tianlala')");

  await t.test('a driver with no jobs has an empty record', async () => {
    const empty = await record('joel');
    assert.deepEqual(empty.jobs, []);
    assert.equal(empty.summary.balance, 0);
    assert.deepEqual(await listDriverBalances(), []);
  });

  await ride(1, 'joel', 'stcpay_manual');
  await ride(2, 'joel', 'cash');
  await ride(3, 'joel', 'stcpay_manual', 'simulated_test');
  await food(1, 'joel', 'delivered');
  await food(2, 'joel', 'out_for_delivery');
  await food(3, 'other', 'delivered');
  await q("UPDATE public.profiles SET cash_owed=35 WHERE id='joel'");

  await t.test('counts finished jobs, and only this driver\'s', async () => {
    const { summary, jobs } = await record('joel');
    assert.deepEqual(jobs.map((j) => j.code).sort(), ['FD-1', 'SM-1', 'SM-2']);
    assert.equal(jobs.find((j) => j.code === 'FD-1').title, 'Tianlala');
    assert.deepEqual(summary, { earned: 169, keptFromCash: 80, paid: 0, owed: 89, cashOwed: 35, balance: 54 });
    assert.equal((await record('other')).summary.balance, 9);
  });

  await t.test('a food job opens with its places, items and photos, but no private details', async () => {
    await q("UPDATE public.merchants SET address='Al Olaya' WHERE id='m1'");
    await q("UPDATE public.orders SET contact_phone='+966500000009',platform_margin_total=22 WHERE id='o1'");
    await q("UPDATE public.deliveries SET pickup_photo_path='FD-1/a.jpg',delivery_photo_path='FD-1/b.jpg' WHERE order_id='o1'");
    await q(`INSERT INTO public.order_items(order_id,name_snapshot,size_snapshot,unit_price,quantity,line_total)
      VALUES('o1','Milk Tea','Large',25,4,100)`);
    const job = await jobDetails('joel', 'food', 'FD-1');
    assert.equal(job.title, 'Tianlala');
    assert.equal(job.customerName, 'cust');
    assert.equal(job.pickup.address, 'Al Olaya');
    assert.equal(job.dropoff.address, 'x');
    assert.equal(job.earned, 9);
    assert.equal(job.cashToHandOver, null);
    assert.deepEqual(job.items, [{ name: 'Milk Tea', option: 'Large', quantity: 4 }]);
    assert.match(job.photos.pickup, /^\/api\/files\/private\?/);
    assert.match(job.photos.delivery, /^\/api\/files\/private\?/);
    assert.doesNotMatch(JSON.stringify(job), /966500000009|example\.com|margin|unit|commission/i);
  });

  await t.test('a cash ride shows what was collected, kept and is to be handed over', async () => {
    await q("INSERT INTO public.driver_cash_ledger(driver_id,booking_id,type,amount,balance_after) VALUES('joel','b2','charge',35,35)");
    const job = await jobDetails('joel', 'ride', 'SM-2');
    assert.deepEqual([job.cash, job.customerPaid, job.earned, job.cashToHandOver], [true, 115, 80, 35]);
    assert.equal(job.photos, null);
    assert.equal((await jobDetails('joel', 'ride', 'SM-1')).cashToHandOver, null);
  });

  await t.test('a cash shop job finds its amount to hand over', async () => {
    await q("INSERT INTO public.merchants(id,name,vertical) VALUES('s1','Shop','shop')");
    await q(`INSERT INTO public.shop_orders(id,order_code,customer_id,merchant_id,subtotal,delivery_fee,driver_fee,
      vat_amount,total,delivery_address,status,payment_status,payment_method)
      VALUES('so1','SH-1','cust','s1',50,10,9,7.5,67.5,'y','delivered','paid','cash')`);
    await person('shopper', 'driver');
    await q("INSERT INTO public.shop_deliveries(order_id,driver_id,status,fee) VALUES('so1','shopper','delivered',10)");
    await q("INSERT INTO public.driver_cash_ledger(driver_id,type,amount,balance_after,note) VALUES('shopper','charge',58.5,58.5,'Cash collected on SH-1')");
    const job = await jobDetails('shopper', 'shop', 'SH-1');
    assert.deepEqual([job.title, job.customerPaid, job.cashToHandOver], ['Shop', 67.5, 58.5]);
  });

  await t.test('only the driver\'s own finished jobs open', async () => {
    assert.equal(await jobDetails('other', 'food', 'FD-1'), null); // someone else's
    assert.equal(await jobDetails('joel', 'food', 'FD-2'), null); // still on the way
    assert.equal(await jobDetails('joel', 'ride', 'SM-3'), null); // test payment
    assert.equal(await jobDetails('joel', 'ride', 'FD-1'), null);
    assert.equal(await jobDetails('joel', 'orders', 'FD-1'), null);
  });

  await t.test('only the customer (or an admin) gets the photos of an order, once delivered', async () => {
    const { getOrderPhotos } = require('../controllers/food/ordersController');
    const get = async (userId, code, role = 'passenger') => {
      const out = { status: 200 };
      const res = { status(s) { out.status = s; return res; }, json(body) { out.body = body; return res; } };
      await getOrderPhotos({ params: { code }, userId, role }, res);
      return out;
    };
    assert.match((await get('cust', 'FD-1')).body.delivery, /^\/api\/files\/private\?/);
    assert.equal((await get('admin', 'FD-1', 'admin')).status, 200);
    const stranger = await get('other', 'FD-1');
    assert.equal(stranger.status, 403);
    assert.equal(stranger.body.pickup, undefined);
    assert.equal((await get('cust', 'FD-404')).status, 404);
    await q("UPDATE public.deliveries SET pickup_photo_path='FD-2/a.jpg' WHERE order_id='o2'");
    assert.deepEqual((await get('cust', 'FD-2')).body, { pickup: null, delivery: null });
  });

  const pay = (amount, driverId = 'joel') => recordPayout({
    driverId, amount, method: 'stcpay', reference: 'REF', adminId: 'admin' });

  await t.test('refuses more than is owed, and people who are not drivers', async () => {
    assert.equal((await pay(54.01)).status, 409);
    assert.equal((await pay(10, 'cust')).status, 404);
    assert.equal((await record('joel')).payments.length, 0);
  });

  await t.test('a part payment uses up the held cash first', async () => {
    assert.deepEqual(await pay(20), { status: 201, offset: 35 });
    const { summary, payments } = await record('joel');
    assert.equal(summary.balance, 34);
    assert.equal(await cashOwed('joel'), 0);
    assert.equal(payments.length, 1); // the deducted cash is not listed twice
    assert.equal(payments[0].cashOffset, 35);
    assert.equal(payments[0].recordedBy, 'admin');
  });

  await t.test('the rest clears the balance, and a repeat is refused', async () => {
    assert.equal((await pay(34)).status, 201);
    assert.equal((await record('joel')).summary.balance, 0);
    assert.equal((await pay(34)).status, 409);
    assert.equal((await record('joel')).summary.paid, 54);
  });

  await t.test('a driver holding more cash than they earned is cleared with zero sent', async () => {
    await q("UPDATE public.profiles SET cash_owed=20 WHERE id='other'");
    assert.equal((await pay(1, 'other')).status, 409);
    assert.deepEqual(await pay(0, 'other'), { status: 201, offset: 9 });
    const { summary } = await record('other');
    assert.equal(summary.owed, 0);
    assert.equal(summary.balance, -11);
  });

  await t.test('many jobs come a page at a time, each exactly once and newest first', async () => {
    await person('busy', 'driver');
    for (let n = 100; n < 123; n++) await (n % 2 ? ride(n, 'busy', 'stcpay_manual') : food(n, 'busy', 'delivered'));
    await q("UPDATE public.orders SET delivered_at='2026-01-05T10:00:00.000Z' WHERE id='o110'");
    const pages = [await list('busy', 'jobs', 1), await list('busy', 'jobs', 2), await list('busy', 'jobs', 3)];
    assert.deepEqual(pages.map((p) => p.items.length), [10, 10, 3]);
    assert.deepEqual(pages[1].pagination, { page: 2, pageSize: 10, total: 23, totalPages: 3 });
    const all = pages.flatMap((p) => p.items);
    assert.equal(new Set(all.map((j) => j.code)).size, 23);
    assert.equal(all.at(-1).code, 'FD-110');
    assert.equal((await list('busy', 'jobs', 99)).pagination.page, 3); // past the end: the last page
    assert.equal((await list('busy', 'jobs', 'abc')).pagination.page, 1);
    assert.equal((await list('busy', 'jobs', 3)).summary.earned, pages[0].summary.earned);
  });

  await t.test('jobs can be narrowed to one service, with the count and earnings of each', async () => {
    const food = await list('busy', 'jobs', 1, 'food');
    assert.equal(food.pagination.total, 12);
    assert.ok(food.items.every((j) => j.kind === 'food'));
    const rides = await list('busy', 'jobs', 2, 'ride');
    assert.deepEqual([rides.pagination.total, rides.items.length], [11, 1]);
    const each = Object.fromEntries(rides.jobTotals.map((k) => [k.kind, [k.total, k.earned]]));
    assert.deepEqual(each, { food: [12, 108], ride: [11, 880] });
    assert.equal(rides.summary.earned, 988); // the balance never depends on the filter
    assert.equal((await list('busy', 'jobs', 1, 'shop')).pagination.total, 0);
    assert.equal((await list('busy', 'jobs', 1, 'nonsense')).pagination.total, 23);
  });

  await t.test('a customer pages through their own orders and rides, with counts per status', async () => {
    const { listTransactions } = require('../controllers/transactionsController');
    const get = async (userId, query = {}) => {
      let body;
      const res = { status() { return res; }, json(data) { body = data; return res; } };
      await listTransactions({ userId, query }, res);
      return body;
    };
    await person('stranger', 'passenger');
    await q("UPDATE public.bookings SET user_id='cust',assigned_driver_id='joel' WHERE id IN ('b1','b2')");
    const first = await get('cust');
    const { total, totalPages } = first.pagination;
    const orders = Number((await q("SELECT count(*) AS n FROM public.orders WHERE customer_id='cust'")).rows[0].n);
    assert.equal(total, orders + 2);
    const seen = [];
    for (let page = 1; page <= totalPages; page++) {
      seen.push(...(await get('cust', { page })).transactions.map((r) => r.record.order_code || r.record.booking_code));
    }
    assert.equal(new Set(seen).size, total);
    assert.equal(seen.length, total);
    const rides = await get('cust', { service: 'ride' });
    assert.deepEqual(rides.transactions.map((r) => r.record.driver_name), ['joel', 'joel']);
    const moving = await get('cust', { status: 'out_for_delivery' });
    assert.deepEqual(moving.transactions.map((r) => r.record.order_code), ['FD-2']);
    assert.equal(moving.counts.reduce((sum, c) => sum + c.total, 0), total);
    assert.deepEqual((await get('stranger')).transactions, []);
    assert.doesNotMatch(JSON.stringify(first), /driver_fee|margin|driver_net/);
  });
});
