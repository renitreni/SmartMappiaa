'use strict';

// Runs against a real SQLite file, because the live site uses one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let hasSqlite = true;
try { require('node:sqlite'); } catch { hasSqlite = false; }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-receipt-'));
Object.assign(process.env, {
  SQLITE_DRIVER: 'node',
  SQLITE_PATH: path.join(dir, 'test.db'),
  APP_SIGNING_KEY: 'test-key-for-receipts-only-0123456789',
  SMTP_HOST: 'smtp.example.com',
  MAIL_FROM: 'shop@example.com',
  PUBLIC_WEB_URL: 'https://example.com/',
  AUTO_VERIFY_STCPAY_TEST_MODE: 'false',
});

test('receipt alerts', { skip: !hasSqlite && 'needs Node 22 or later' }, async (t) => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/migrate.js')], { env: process.env, stdio: 'pipe' });
  const mails = [];
  let mailFails = false;
  t.mock.method(require('nodemailer'), 'createTransport', () => ({
    sendMail: async (mail) => { if (mailFails) throw new Error('mail is down'); mails.push(mail); },
  }));
  t.mock.method(console, 'error', () => {});
  const database = require('../lib/database/pool');
  const admins = require('../controllers/adminAdminsController');
  const { notifyReceipt } = require('../lib/notifications');
  t.after(async () => {
    await database.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const q = async (sql, values) => (await database.query(sql, values)).rows;
  const call = async (handler, req) => {
    const res = { code: 200, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; } };
    await handler(req, res);
    return res;
  };
  const alerts = (id, email) => call(admins.setReceiptAlerts, { adminId: 'boss', params: { id }, body: { email } });
  const inbox = (code) => q("SELECT user_id,type FROM public.notification_events WHERE code=$1 AND user_id<>'cust' ORDER BY user_id", [code]);
  const settled = async (code, count) => {
    for (let i = 0; i < 100 && ((await inbox(code)).length < count || mails.length < count); i++) {
      await new Promise((resolve) => { setTimeout(resolve, 10); });
    }
  };

  for (const [id, role] of [['cust', 'passenger'], ['boss', 'admin'], ['ruth', 'admin'], ['left', 'admin']]) {
    await q('INSERT INTO public.app_users(id,email,password_hash) VALUES($1,$2,$3)', [id, `${id}@example.com`, 'x']);
    await q('INSERT INTO public.profiles(id,email,full_name,role) VALUES($1,$2,$1,$3)', [id, `${id}@example.com`, role]);
  }
  await q("INSERT INTO public.merchants(id,name) VALUES('m1','Tianlala')");
  await q("INSERT INTO public.merchants(id,name,vertical) VALUES('s1','Shop','shop')");
  await q(`INSERT INTO public.orders(id,order_code,customer_id,merchant_id,subtotal,delivery_fee,driver_fee,vat_amount,total,
    delivery_address,contact_phone,payment_method) VALUES('o1','FD-1','cust','m1',100,10,9,15,125,'Secret Street','0500000000','stcpay')`);
  await q(`INSERT INTO public.bookings(id,booking_code,trip_type,pickup_address,dropoff_address,pickup_datetime,
    fare_amount,vat_amount,total_amount,payment_method) VALUES('b1','SM-1','house_to_airport','a','b',now(),100,15,115,'stcpay_manual')`);

  await t.test('nobody is alerted while every switch is off', async () => {
    await notifyReceipt('food', { code: 'FD-0', amount: 10 });
    assert.deepEqual(await inbox('FD-0'), []);
    assert.equal(mails.length, 0);
  });

  await t.test('only admins with a real address can be switched on', async () => {
    assert.equal((await alerts('cust', 'cust@example.com')).code, 409);
    assert.equal((await alerts('nobody', 'a@example.com')).code, 404);
    for (const bad of ['', 'not an email', 'a@example.com,b@example.com', undefined]) {
      assert.equal((await alerts('ruth', bad)).code, 400);
    }
    const on = await alerts('ruth', ' ruth.inbox@example.com ');
    assert.deepEqual(on.body, { receipt_alert_email: 'ruth.inbox@example.com', emailReady: true, emailSent: true });
    assert.equal(mails.pop().to.address, 'ruth.inbox@example.com');
    const listed = await call(admins.listAllUsers, { query: { search: 'ruth' } });
    assert.equal(listed.body.data[0].receipt_alert_email, 'ruth.inbox@example.com');
    await alerts('left', 'left@example.com');
    await q("UPDATE public.profiles SET disabled_at=now() WHERE id='left'");
    mails.length = 0;
  });

  await t.test('a food receipt reaches the switched-on admin once', async () => {
    const { recordPayment } = require('../controllers/food/ordersController');
    const upload = () => call(recordPayment, {
      params: { code: 'FD-1' }, userId: 'cust', role: 'passenger', body: { path: 'FD-1/receipt.jpg' },
    });
    assert.equal((await upload()).code, 201);
    await settled('FD-1', 1);
    assert.equal((await upload()).code, 201);
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    assert.deepEqual((await inbox('FD-1')).map((n) => ({ ...n })), [{ user_id: 'ruth', type: 'admin_food_receipt' }]);
    assert.equal(mails.length, 1);
    const [mail] = mails;
    assert.equal(mail.to.address, 'ruth.inbox@example.com');
    assert.match(mail.subject, /Food order receipt to check: SAR 125\.00/);
    assert.match(mail.text, /https:\/\/example\.com\/admin\?tab=restaurant/);
    assert.doesNotMatch(JSON.stringify(mail), /Secret Street|0500000000|cust@/);
    mails.length = 0;
  });

  await t.test('a ride receipt is saved and alerted even when email is down', async () => {
    mailFails = true;
    const { recordPaymentProof } = require('../controllers/paymentsController');
    const res = await call(recordPaymentProof, { params: { bookingCode: 'SM-1' }, body: { path: 'SM-1/receipt.jpg' } });
    assert.equal(res.code, 201);
    for (let i = 0; i < 100 && !(await inbox('SM-1')).length; i++) await new Promise((r) => { setTimeout(r, 10); });
    assert.equal((await inbox('SM-1'))[0].type, 'admin_ride_receipt');
    assert.deepEqual((await alerts('ruth', 'new@example.com')).body, { receipt_alert_email: 'new@example.com', emailReady: true, emailSent: false });
    mailFails = false;
  });

  await t.test('alerts still show on the website before email is set up', async () => {
    const { config } = require('../lib/config');
    const host = config.email.smtpHost;
    config.email.smtpHost = '';
    try {
      assert.deepEqual((await alerts('ruth', 'new@example.com')).body, { receipt_alert_email: 'new@example.com', emailReady: false, emailSent: false });
      await notifyReceipt('food', { code: 'FD-2', amount: 10 });
      assert.deepEqual((await inbox('FD-2')).map((n) => n.user_id), ['ruth']);
      assert.equal(mails.length, 0);
    } finally { config.email.smtpHost = host; }
  });

  await t.test('a shop receipt goes to switched-on admins only, and off stops alerts', async () => {
    await notifyReceipt('shop', { code: 'SH-1', amount: 77.9 });
    assert.deepEqual((await inbox('SH-1')).map((n) => n.user_id), ['ruth']);
    assert.equal(mails.pop().to.address, 'new@example.com');
    assert.equal((await alerts('ruth', null)).body.receipt_alert_email, null);
    await notifyReceipt('shop', { code: 'SH-2', amount: 10 });
    assert.deepEqual(await inbox('SH-2'), []);
    assert.equal(mails.length, 0);
  });
});
