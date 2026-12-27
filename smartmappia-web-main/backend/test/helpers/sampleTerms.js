// Round sample prices for tests of the pricing LOGIC (splits, rounding,
// boundaries), so repricing the platform does not rewrite their arithmetic.
// The prices customers are really charged are pinned in money-defaults.test.js
// and fare.test.js. Require this instead of ./pureEnv, before lib/config.
const pure = require('./pureEnv');

Object.assign(process.env, {
  DELIVERY_SURCHARGE_PER_KM: '0.25',
  FOOD_MIN_ORDER: '30',
  FOOD_DELIVERY_FEE: '10',
  FOOD_MARGIN_MEAL: '5',
  FOOD_MARGIN_DRINK: '3',
  MERCHANT_CREDIT_LIMIT: '300',
  SHOP_MIN_ORDER: '50',
  SHOP_DELIVERY_FEE: '15',
  SHOP_DEFAULT_MARGIN: '5',
});

module.exports = pure;
