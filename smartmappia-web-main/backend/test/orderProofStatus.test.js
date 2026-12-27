'use strict';

require('./helpers/pureEnv');
const test = require('node:test');
const assert = require('node:assert/strict');
const database = require('../lib/database/pool');

for (const vertical of ['food', 'shop']) {
  const orders = require('../controllers/' + vertical + '/ordersController');
  const table = vertical === 'food' ? 'order_payments' : 'shop_order_payments';
  test(vertical + ' distinguishes an awaiting order from a submitted proof', async (t) => {
    const order = { id: 'id', order_code: 'code', customer_id: 'customer',
      payment_method: 'stcpay', payment_status: 'awaiting', total: 30 };
    let submitted = false;
    t.mock.method(database, 'query', async (sql, params) => {
      if (sql.includes('public.' + table)) {
        assert.deepEqual(params, [order.id]);
        assert.match(sql, /proof_path/);
        return { rows: submitted ? [{}] : [] };
      }
      return { rows: sql.includes('order_code') ? [order] : [] };
    });
    const req = { params: { code: order.order_code }, userId: order.customer_id };
    const res = { json: data => data };
    assert.equal((await orders.getPaymentInfo(req, res)).proofSubmitted, false);
    submitted = true;
    const info = await orders.getPaymentInfo(req, res);
    assert.equal(info.proofSubmitted, true);
    assert.equal(info.paymentStatus, 'awaiting');
    order.payment_status = 'failed';
    assert.equal((await orders.getPaymentInfo(req, res)).proofSubmitted, false);
  });
}
