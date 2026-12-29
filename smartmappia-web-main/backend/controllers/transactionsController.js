'use strict';

// GET /api/transactions?service=food|ride&status=...&page=1
// The signed-in customer's food orders and rides, a page at a time, with the
// number of records behind each filter.
const repository = require('../repositories/transactionsRepository');
const { paging } = require('../lib/paging');

async function listTransactions(req, res) {
  try {
    const service = ['food', 'ride'].includes(req.query.service) ? req.query.service : null;
    const status = typeof req.query.status === 'string' ? req.query.status.slice(0, 40) : '';
    const counts = (await repository.counts(req.userId)).filter((c) => !service || c.service === service);
    const total = counts.filter((c) => !status || c.status === status).reduce((sum, c) => sum + c.total, 0);
    const { pagination, limit, offset } = paging(req.query.page, total);
    return res.json({
      transactions: await repository.page(req.userId, { service, status, limit, offset }),
      counts,
      pagination,
    });
  } catch (err) {
    console.error('listTransactions error:', err);
    return res.status(500).json({ error: 'Could not load your transactions' });
  }
}

module.exports = { listTransactions };
