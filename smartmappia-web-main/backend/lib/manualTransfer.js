// ---------------------------------------------------------------------
// Pay-by-transfer details: the STC Pay number and bank account that
// customers send money to.
//
// There are two sets. `main` covers everything. `food` is optional and
// replaces it for restaurant orders.
//
// The details are admin settings (lib/settings.js). They are never written
// in code: this repository is public and the account belongs to a person.
// ---------------------------------------------------------------------
const { config } = require('./config');
const { getPaymentAccounts, getStcPayEnabled } = require('./settings');

const STC_NUMBER = /^(?:\+?966|0)5\d{8}$/;
const compact = (value) => String(value ?? '').replace(/[\s-]/g, '');
const text = (value) => String(value ?? '').trim();

// ISO 13616 check digits. Catches a mistyped digit before a customer sends
// money to it. Saudi IBANs are always 24 characters.
function isValidIban(value) {
  const iban = compact(value).toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  if (iban.startsWith('SA') && !/^SA\d{22}$/.test(iban)) return false;
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55);
  let rest = 0;
  for (const digit of digits) rest = (rest * 10 + Number(digit)) % 97;
  return rest === 1;
}

// One set of accounts. STC Pay is a pair and the bank account is a trio:
// each is filled in completely or left out.
function parseSet(input, label, errors) {
  const source = input && typeof input === 'object' ? input : {};
  const set = {
    // A mobile number, or the IBAN that STC Bank gives its customers.
    stc_number: compact(source.stc_number).toUpperCase(),
    stc_name: text(source.stc_name),
    bank_name: text(source.bank_name),
    bank_account_name: text(source.bank_account_name),
    bank_iban: compact(source.bank_iban).toUpperCase(),
  };
  const stc = [set.stc_number, set.stc_name];
  if (stc.some(Boolean)) {
    if (!stc.every(Boolean)) {
      errors.push(`${label}: fill in both the STC Pay number and the name on it`);
    } else if (!STC_NUMBER.test(set.stc_number) && !isValidIban(set.stc_number)) {
      errors.push(`${label}: enter the STC mobile number (05XXXXXXXX) or the STC Bank IBAN, and check it for a typing mistake`);
    }
  }
  const bank = [set.bank_name, set.bank_account_name, set.bank_iban];
  if (bank.some(Boolean)) {
    if (!bank.every(Boolean)) {
      errors.push(`${label}: fill in the bank name, the account name and the IBAN, or leave all three empty`);
    } else if (!isValidIban(set.bank_iban)) {
      errors.push(`${label}: this IBAN is not valid. Please check it for a typing mistake`);
    }
  }
  if (Object.values(set).some((value) => value.length > 80)) {
    errors.push(`${label}: each field can be at most 80 characters`);
  }
  return set;
}

const hasAccount = (set) => !!(set && (set.stc_number || set.bank_iban));

// Validates what the admin typed. Returns { errors } or { accounts }.
function parsePaymentAccounts(input) {
  const errors = [];
  const accounts = {
    main: parseSet(input.main, 'Main account', errors),
    food: parseSet(input.food, 'Food account', errors),
  };
  if (!errors.length && !hasAccount(accounts.main)) {
    errors.push('Main account: enter an STC Pay number or a bank account');
  }
  return errors.length ? { errors } : { accounts };
}

// What a customer of this service ('ride' | 'food' | 'shop') may be shown.
// The two sets are never mixed: a food account with only a bank must not send
// half of the food money to the company's STC Pay number.
async function transferOptions(service) {
  const [stcOn, saved] = await Promise.all([getStcPayEnabled(), getPaymentAccounts()]);
  const set = service === 'food' && hasAccount(saved?.food) ? saved.food : saved?.main;
  // Nothing saved yet: the number in the server's own settings still applies.
  const { number, recipientName } = hasAccount(set)
    ? { number: set.stc_number, recipientName: set.stc_name }
    : config.stcPay;
  const showStc = stcOn && (!hasAccount(set) || !!number);
  return {
    stcPay: showStc ? { number, recipientName } : null,
    bankTransfer: set?.bank_iban
      ? { bankName: set.bank_name, accountName: set.bank_account_name, iban: set.bank_iban }
      : null,
  };
}

// The payment-info fields shared by all three services.
//
// Installed copies of the phone app only know the STC Pay box. They hide the
// whole payment step unless `stcPayAvailable` is true, and they print
// `instructions`. So the flag means "some transfer method is on offer" and the
// bank account is spelled out in the instructions too.
async function transferPaymentInfo({ service, amount, reference }) {
  const { stcPay, bankTransfer } = await transferOptions(service);
  const confirms = service === 'ride' ? 'booking' : 'order';
  const sar = `SAR ${Number(amount).toFixed(2)}`;
  const instructions = [];
  if (stcPay) {
    instructions.push(isValidIban(stcPay.number)
      ? `Send ${sar} from the STC app or your bank to STC Bank, IBAN ${stcPay.number} (${stcPay.recipientName}).`
      : `Open STC Pay and send ${sar} to ${stcPay.number} (${stcPay.recipientName}).`);
  }
  if (bankTransfer) {
    instructions.push(
      `${stcPay ? 'Or send' : 'Send'} ${sar} from your bank to ${bankTransfer.bankName}, ` +
        `IBAN ${bankTransfer.iban} (${bankTransfer.accountName}).`
    );
  }
  if (instructions.length) {
    instructions.push(
      `Put your ${confirms} code ${reference} in the transfer note.`,
      'Take a screenshot of the successful transfer.',
      `Upload that screenshot below to confirm your ${confirms}.`
    );
  }
  return { stcPayAvailable: !!(stcPay || bankTransfer), stcPay, bankTransfer, instructions };
}

module.exports = { isValidIban, parsePaymentAccounts, transferOptions, transferPaymentInfo };
