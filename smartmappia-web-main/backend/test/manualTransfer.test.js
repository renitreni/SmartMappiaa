require('./helpers/pureEnv');

const test = require('node:test');
const assert = require('node:assert/strict');

// Replace the repository before loading the service so tests never open a socket.
const repositoryPath = require.resolve('../repositories/appSettingsRepository');
const rows = new Map();
require.cache[repositoryPath] = {
  id: repositoryPath,
  filename: repositoryPath,
  loaded: true,
  paths: [],
  exports: {
    getSetting: async (key) => ({ data: rows.has(key) ? { value: rows.get(key) } : null, error: null }),
    setSetting: async (key, value) => { rows.set(key, value); return { data: null, error: null }; },
  },
};
const auditPath = require.resolve('../lib/audit');
const audited = [];
require.cache[auditPath] = {
  id: auditPath, filename: auditPath, loaded: true, paths: [],
  exports: { logAudit: async (row) => { audited.push(row); } },
};

const { clearSettingsCache } = require('../lib/settings');
const { config } = require('../lib/config');
const { isValidIban, parsePaymentAccounts, transferPaymentInfo } = require('../lib/manualTransfer');
const { updateSettings, publicPaymentOptions } = require('../controllers/adminAdminsController');

// The published example IBAN for Saudi Arabia, not a real account.
const IBAN = 'SA0380000000608010167519';
const COMPANY = { stc_number: '0500000000', stc_name: 'Test Company' };
const PERSON = { bank_name: 'Test Bank', bank_account_name: 'Test Person', bank_iban: IBAN };
const BLANK = { stc_number: '', stc_name: '', bank_name: '', bank_account_name: '', bank_iban: '' };
const GOOD = { main: { ...BLANK, ...COMPANY }, food: { ...BLANK, ...PERSON } };

function reset(values = {}) {
  rows.clear();
  audited.length = 0;
  for (const [key, value] of Object.entries(values)) rows.set(key, value);
  clearSettingsCache();
}

function response() {
  return {
    code: 200, body: null,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
}
const save = async (accounts, isSuper = true) => {
  const res = response();
  await updateSettings(
    { body: { payment_accounts: accounts }, adminId: 'a1', profile: { is_super_admin: isSuper } }, res);
  return res;
};
const info = (service) => transferPaymentInfo({ service, amount: 57.5, reference: 'REF-1' });

test('the IBAN check catches typing mistakes', () => {
  assert.equal(isValidIban(IBAN), true);
  assert.equal(isValidIban('sa03 8000 0000 6080 1016 7519'), true);
  assert.equal(isValidIban('SA0380000000608010167591'), false); // two digits swapped
  assert.equal(isValidIban('SA038000000060801016751'), false); // one missing
  assert.equal(isValidIban(''), false);
});

test('STC Pay is a pair, the bank is a trio, and the company set cannot be empty', () => {
  const main = (set) => parsePaymentAccounts({ main: set, food: {} });
  assert.ok(main({ ...PERSON, bank_name: '' }).errors);
  assert.ok(main({ ...COMPANY, stc_number: '12345' }).errors);
  assert.ok(main({ ...COMPANY, stc_name: ' ' }).errors);
  assert.ok(main({}).errors);
  assert.ok(parsePaymentAccounts({}).errors);
  assert.ok(parsePaymentAccounts({ main: COMPANY, food: { bank_iban: IBAN } }).errors);
  assert.ok(main({ stc_number: '+966500000000', stc_name: 'A' }).accounts);
  assert.equal(main({ ...PERSON, bank_iban: 'sa03 8000 0000 6080 1016 7519' }).accounts.main.bank_iban, IBAN);
});

test('with nothing saved the server file still decides, as before', async () => {
  reset();
  for (const service of ['ride', 'food', 'shop']) {
    const out = await info(service);
    assert.equal(out.stcPay.number, config.stcPay.number);
    assert.equal(out.bankTransfer, null);
    assert.equal(out.instructions.length, 4);
  }
});

test('food money and ride money go to their own accounts and never mix', async () => {
  reset();
  assert.equal((await save(GOOD)).code, 200);
  for (const service of ['ride', 'shop']) {
    const out = await info(service);
    assert.deepEqual(out.stcPay, { number: '0500000000', recipientName: 'Test Company' });
    assert.equal(out.bankTransfer, null);
    assert.doesNotMatch(JSON.stringify(out), /Test Person|SA03/);
  }
  const food = await info('food');
  assert.equal(food.stcPay, null);
  assert.equal(food.bankTransfer.iban, IBAN);
  assert.doesNotMatch(JSON.stringify(food), /Test Company|0500000000/);
});

test('STC details can be an IBAN instead of a mobile number', async () => {
  reset();
  assert.ok(parsePaymentAccounts({ main: { stc_number: 'SA0380000000608010167591', stc_name: 'A' } }).errors);
  assert.equal((await save({ main: { stc_number: 'sa03 8000 0000 6080 1016 7519', stc_name: 'Test Person' }, food: {} })).code, 200);
  const out = await info('ride');
  assert.equal(out.stcPay.number, IBAN);
  assert.match(out.instructions[0], /^Send SAR 57\.50 from the STC app or your bank to STC Bank, IBAN /);
});

test('without a food account, food uses the company account', async () => {
  reset({ payment_accounts: { main: GOOD.main, food: BLANK } });
  assert.equal((await info('food')).stcPay.number, '0500000000');
});

test('installed apps can still pay when only a bank account is offered', async () => {
  // They hide the payment step unless this flag is true, and read the lines.
  reset({ payment_accounts: GOOD });
  const out = await info('food');
  assert.equal(out.stcPayAvailable, true);
  assert.match(out.instructions[0], new RegExp(`^Send SAR 57\\.50 .*${IBAN}`));
  assert.match(out.instructions[1], /order code REF-1/);
});

test('hiding STC Pay leaves only bank accounts on offer', async () => {
  reset({ stcpay_enabled: false, payment_accounts: GOOD });
  assert.equal((await info('ride')).stcPayAvailable, false);
  assert.deepEqual((await info('ride')).instructions, []);
  assert.equal((await info('food')).stcPayAvailable, true);
});

test('only a super admin can change where the money goes', async () => {
  reset();
  assert.equal((await save(GOOD, false)).code, 403);
  assert.equal(rows.has('payment_accounts'), false);
});

test('a bad IBAN is refused and nothing is saved', async () => {
  reset();
  assert.equal((await save({ ...GOOD, food: { ...PERSON, bank_iban: 'SA0380000000608010167591' } })).code, 400);
  assert.equal(rows.has('payment_accounts'), false);
});

test('the activity log keeps only the last four digits', async () => {
  reset();
  await save(GOOD);
  const logged = JSON.stringify(audited);
  assert.match(logged, /7519/);
  assert.doesNotMatch(logged, new RegExp(IBAN));
  assert.doesNotMatch(logged, /0500000000/);
});

test('the public options say what is offered without any account details', async () => {
  reset({ payment_accounts: GOOD });
  const res = response();
  await publicPaymentOptions({}, res);
  assert.deepEqual(res.body, {
    ride: { stcPay: true, bankTransfer: false },
    food: { stcPay: false, bankTransfer: true },
    shop: { stcPay: true, bankTransfer: false },
  });
});
