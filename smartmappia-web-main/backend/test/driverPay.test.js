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

test('driver pay records', { skip: !hasSqlite && 'needs Node 22 or later' }, async (t) => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/migrate.js')], { env: process.env, stdio: 'pipe' });
  const database = require('../lib/database/pool');
  const { recordPayout, driverRecord, listDriverBalances } = require('../lib/driverPay');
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
  const record = async (id) => driverRecord(id, await cashOwed(id));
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
});
