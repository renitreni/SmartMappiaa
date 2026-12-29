// ---------------------------------------------------------------------
// Driver pay records
//   - getMyEarnings     : GET  /api/driver/earnings
//   - listBalances      : GET  /api/admin/drivers/balances
//   - getDriverEarnings : GET  /api/admin/drivers/:driverId/earnings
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

async function sendRecord(res, driverId, status = 200) {
  const cash = await adminRepository.cashProfile(driverId);
  if (!cash) return res.status(404).json({ error: 'Driver not found' });
  return res.status(status).json(await driverPay.driverRecord(driverId, cash.cash_owed));
}

const getMyEarnings = guarded('getMyEarnings', 'Could not load your earnings',
  (req, res) => sendRecord(res, req.driverId));

const listBalances = guarded('listDriverBalances', 'Could not load the driver balances',
  async (req, res) => res.json({ drivers: await driverPay.listDriverBalances() }));

const getDriverEarnings = guarded('getDriverEarnings', 'Could not load this driver',
  (req, res) => sendRecord(res, req.params.driverId));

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
  return sendRecord(res, driverId, 201);
});

module.exports = { getMyEarnings, listBalances, getDriverEarnings, createPayout };
