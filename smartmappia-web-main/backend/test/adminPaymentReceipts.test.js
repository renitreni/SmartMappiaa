'use strict';

require('./helpers/pureEnv');
process.env.APP_SIGNING_KEY = 'test-only-app-signing-key-not-for-production';
const test = require('node:test');
const assert = require('node:assert/strict');
const database = require('../lib/database/pool');
const { verifyGrant } = require('../lib/fileGrants');
const { config } = require('../lib/config');

for (const [name, code, pathField] of [
  ['Food', 'FD-1', 'gateway_raw'],
  ['Food', 'FD-2', 'proof_path'],
  ['Shop', 'SH-1', 'receipt_path'],
]) {
  test(name + ' admin can open private receipt from ' + pathField, async t => {
    const { listOrders } = require('../controllers/' + name.toLowerCase() + '/admin' + name + 'Controller');
    const path = code + '/transfer.pdf';
    const row = { id: 'order', order_code: code, status: 'pending', payment_method: 'stcpay', payment_status: 'awaiting' };
    t.mock.method(database, 'query', async sql => {
      if (sql.includes('count(*)')) return { rows: [{ total: 1 }] };
      if (sql.includes('audit_logs')) return { rows: [] };
      if (sql.includes('FROM public.order_payments')) {
        assert.match(sql, /proof_path/);
        return { rows: [{ order_id: row.id, [pathField]: pathField === 'gateway_raw' ? { proof_path: path } : path }] };
      }
      if (name === 'Shop') {
        assert.match(sql, /FROM public.shop_order_payments/);
        row.receipt_path = path;
      }
      return { rows: [row] };
    });
    const res = { status(n) { assert.fail('HTTP ' + n); }, json: body => body };
    const result = await listOrders({ query: {} }, res);
    const order = result.data[0];
    assert.equal(order.orderCode, code);
    assert.equal(order.paymentStatus, 'awaiting');
    assert.equal(result.pagination.total, 1);
    const url = new URL(order.proofUrl, 'http://localhost');
    assert.equal(url.pathname, '/api/files/private');
    const grant = verifyGrant(url.searchParams.get('grant'), 'download');
    assert.equal(grant.bucket, config.proofs.bucket);
    assert.equal(grant.path, path);
  });
}
