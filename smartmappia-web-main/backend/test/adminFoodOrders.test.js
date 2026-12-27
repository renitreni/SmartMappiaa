'use strict';

require('./helpers/pureEnv');
const test = require('node:test');
const assert = require('node:assert/strict');
const database = require('../lib/database/pool');
const { listOrders } = require('../controllers/food/adminFoodController');

for (const populated of [false, true]) {
  test('admin food orders returns ' + (populated ? 'a populated second page' : 'an empty first page'), async t => {
    const page = populated ? 2 : 1;
    const total = populated ? 11 : 0;
    let selection;
    t.mock.method(database, 'query', async (sql, values) => {
      if (sql.includes('audit_logs')) return { rows: [] };
      if (sql.includes('count(*)')) return { rows: [{ total }] };
      selection = { sql, values };
      return { rows: populated ? [{
        id: 'order', order_code: 'FD-1', merchant_id: 'm', merchant_name: 'Cafe',
        customer_full_name: 'Sam', payment_status: 'paid', status: 'accepted',
      }] : [] };
    });
    const response = { code: 200, status(code) { this.code = code; return this; }, json(data) { return data; } };
    const body = await listOrders({ query: { page, limit: 10, search: 'Cafe', filters: '{"payment_status":"paid"}' } }, response);
    assert.equal(response.code, 200);
    assert.equal(body.pagination.total, total);
    assert.equal(body.pagination.page, page);
    assert.equal(body.pagination.totalPages, populated ? 2 : 0);
    assert.deepEqual(selection.values, ['paid', '%Cafe%', 10, (page - 1) * 10]);
    assert.match(selection.sql, /c\.full_name ILIKE \$2 OR m\.name ILIKE \$2/);
    assert.equal(body.data.length, populated ? 1 : 0);
    if (populated) {
      assert.equal(body.data[0].orderCode, 'FD-1');
      assert.equal(body.data[0].merchantName, 'Cafe');
      assert.equal(body.data[0].customerName, 'Sam');
    }
  });
}
