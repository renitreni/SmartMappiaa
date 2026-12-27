require('./helpers/pureEnv');

const test = require('node:test');
const assert = require('node:assert/strict');

const { quoteFare, fareBreakdown, payableAmount, bookingVat, FARE_BASE, SERVICE_FEE_RATE } = require('../lib/fare');
const { round2 } = require('../lib/money');

test('the fare ladder is base 1709 plus a 3.75 percent service fee, ex-VAT', () => {
  const quote = quoteFare({ distanceKm: null });
  assert.equal(quote.base, 1709);
  assert.equal(quote.serviceFee, 64.09);
  // 1773.09 is the figure stored in bookings.fare_amount and the ONLY base the
  // driver commission is computed from.
  assert.equal(quote.amount, 1773.09);
  assert.equal(quote.currency, 'PHP');
});

test('the passenger pays the fare plus VAT on it', () => {
  const quote = quoteFare({ distanceKm: null });
  assert.equal(quote.vatAmount, 212.77); // 12% of 1773.09
  assert.equal(quote.totalAmount, 1985.86);
});

test('the distance surcharge sits beside VAT: inside the total, outside the commission base', () => {
  // A 20 km trip, the worked example in the module header. Folding the
  // surcharge into `amount` would hand roughly 80% of it to the driver, which
  // is the opposite of the intent -- it is platform revenue.
  const quote = quoteFare({ distanceKm: 20 });
  assert.equal(quote.amount, 1773.09, 'the commission base does not move with distance');
  assert.equal(quote.distanceSurcharge, 21.35);
  assert.equal(quote.vatAmount, 215.33); // VAT on 1794.44: the extra km are taxable too
  assert.equal(quote.totalAmount, 2009.77);
});

test('the service fee is charged on the base only, never on the surcharge', () => {
  const near = quoteFare({ distanceKm: 5 });
  const far = quoteFare({ distanceKm: 45 });
  assert.equal(near.serviceFee, far.serviceFee);
  assert.equal(far.serviceFee, round2(FARE_BASE * SERVICE_FEE_RATE));
});

test('rides have no distance cap', () => {
  // exceedsMaxRadius is a delivery rule. A 400 km airport transfer is a
  // legitimate booking and refusing it would be a new restriction.
  const quote = quoteFare({ distanceKm: 400 });
  assert.equal(quote.distanceSurcharge, 1643.95); // 385 chargeable km at 4.27
  assert.equal(quote.totalAmount, 3827.08);
});

test('a ride with no coordinates is quoted at the flat fare, not refused', () => {
  assert.equal(quoteFare().distanceSurcharge, 0);
  assert.equal(quoteFare({}).amount, 1773.09);
});

test('a stored fare breaks back down into exactly the base and fee that made it', () => {
  // Receipts and driver instructions derive this from the snapshot, so it has
  // to round-trip.
  assert.deepEqual(fareBreakdown(1773.09), {
    base: 1709,
    serviceFeeRate: 0.0375,
    serviceFee: 64.09,
    total: 1773.09,
    currency: 'PHP',
  });
});

test('breaking down a TOTAL instead of a fare invents a base fare nobody was charged', () => {
  // Pinned as a trap, not as desired behaviour: the 1.0375 ratio only holds
  // for base + service fee. total_amount also carries VAT and the surcharge,
  // so passing it here silently produces a 1914.08 base for a 1709 ride.
  assert.equal(fareBreakdown(1985.86).base, 1914.08);
  assert.notEqual(fareBreakdown(1985.86).base, FARE_BASE);
});

test('the amount to charge or collect is the stored total, VAT included', () => {
  assert.equal(payableAmount({ fare_amount: 1773.09, total_amount: 1985.86 }), 1985.86);
});

test('a booking created before VAT was stored falls back to the bare fare', () => {
  // Pre-0025 bookings genuinely had no VAT line; charging them a recomputed
  // one would bill a passenger for tax that was never agreed.
  assert.equal(payableAmount({ fare_amount: 1773.09, total_amount: null }), 1773.09);
  assert.equal(payableAmount({ fare_amount: 1773.09, total_amount: 0 }), 1773.09);
  assert.equal(payableAmount(null), 0);
});

test('VAT on a stored booking is read from the row, never recomputed', () => {
  assert.equal(bookingVat({ vat_amount: 15.75 }), 15.75);
  assert.equal(bookingVat({ vat_amount: null }), 0);
  assert.equal(bookingVat({}), 0);
  assert.equal(bookingVat(null), 0);
});
