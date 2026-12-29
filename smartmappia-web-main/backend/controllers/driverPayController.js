// ---------------------------------------------------------------------
// Driver pay records
//   - getMyEarnings     : GET  /api/driver/earnings?list=jobs|payments&kind=ride|food|shop&page=1
//   - getMyJob          : GET  /api/driver/earnings/:kind/:code
//   - listBalances      : GET  /api/admin/drivers/balances
//   - getDriverEarnings : GET  /api/admin/drivers/:driverId/earnings
//   - getDriverJob      : GET  /api/admin/drivers/:driverId/earnings/:kind/:code
//   - createPayout      : POST /api/admin/drivers/:driverId/payouts
// ---------------------------------------------------------------------
const driverPay = require('../lib/driverPay');
const adminRepository = require('../repositories/adminRepository');
const { logAudit } = require('../lib/audit');

const guarded = (name, message, handler) => async (req, res) => {
  try {
    return await handler(req, res);
  } catch (err) {
    console.error(`${name} error:`, err);
    return res.status(500).json({ error: message });
  }
};

async function sendRecord(res, driverId, query) {
  const cash = await adminRepository.cashProfile(driverId);
  if (!cash) return res.status(404).json({ error: 'Driver not found' });
  return res.json(await driverPay.driverRecord(driverId, cash.cash_owed, query));
}

const getMyEarnings = guarded('getMyEarnings', 'Could not load your earnings',
  (req, res) => sendRecord(res, req.driverId, req.query));

async function sendJob(res, driverId, { kind, code }) {
  const job = await driverPay.jobDetails(driverId, kind, code);
  return job ? res.json(job) : res.status(404).json({ error: 'Job not found' });
}

const getMyJob = guarded('getMyJob', 'Could not load this job',
  (req, res) => sendJob(res, req.driverId, req.params));

const getDriverJob = guarded('getDriverJob', 'Could not load this job',
  (req, res) => sendJob(res, req.params.driverId, req.params));

const listBalances = guarded('listDriverBalances', 'Could not load the driver balances',
  async (req, res) => res.json({ drivers: await driverPay.listDriverBalances() }));

const getDriverEarnings = guarded('getDriverEarnings', 'Could not load this driver',
  (req, res) => sendRecord(res, req.params.driverId, req.query));

const createPayout = guarded('createPayout', 'Could not record the payout', async (req, res) => {
  const { driverId } = req.params;
  const { amount, method, reference } = req.body;
  const result = await driverPay.recordPayout({
    driverId, amount, method, reference: reference || null, adminId: req.adminId,
  });
  if (result.error) return res.status(result.status).json({ error: result.error });
  logAudit({
    actorId: req.adminId,
    action: 'driver.payout',
    resourceType: 'profile',
    resourceId: driverId,
    meta: { amount, cash_offset: result.offset, method },
  });
  const cash = await adminRepository.cashProfile(driverId);
  return res.status(201).json({ summary: await driverPay.driverSummary(driverId, cash.cash_owed) });
});

module.exports = {
  getMyEarnings, getMyJob, listBalances, getDriverEarnings, getDriverJob, createPayout,
};
