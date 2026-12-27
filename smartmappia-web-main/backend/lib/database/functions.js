'use strict';

const { checkedTotal, checkedLine } = require('../money');

// JavaScript ports of the PL/pgSQL functions in migrations/postgres/0003_functions.sql.
// Each runs synchronously against the single better-sqlite3 handle, inside the
// caller's transaction (or its own when called standalone), so the original
// all-or-nothing behaviour is preserved.

function fail(message, code, detail) {
  const error = new Error(message);
  error.code = code;
  if (detail !== undefined) error.detail = detail;
  return error;
}

function asObject(value) {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

function blank(value) {
  return value === undefined || value === null || value === '' ? null : value;
}

function num(value) {
  const n = blank(value) === null ? null : Number(value);
  return n === null || Number.isNaN(n) ? null : n;
}

const nowIso = () => new Date().toISOString();
// The rounded amount from the caller, in the exact form the CHECK recomputes.
// A total that is really wrong is passed through, so the CHECK still refuses it.
const asChecked = (given, exact) => (given !== null && sameMoney(given, exact) ? exact : given);
const sameMoney = (a, b) => Math.abs(Number(a) - Number(b)) < 0.0005;

function shopPlaceOrder(db, pOrder, pLines) {
  const order = asObject(pOrder);
  const lines = asObject(pLines);
  if (!order || typeof order !== 'object' || Array.isArray(order)) {
    throw fail('Order must be an object', '22023');
  }
  const customer = blank(order.customer_id);
  const merchant = blank(order.merchant_id);
  if (!customer || !merchant) throw fail('customer_id and merchant_id are required', '23502');
  if (!Array.isArray(lines) || lines.length === 0) {
    throw fail('At least one order line is required', '22023');
  }

  const cart = db.prepare('SELECT id FROM shop_carts WHERE customer_id=? AND merchant_id=?')
    .get(customer, merchant)?.id;
  const cartCount = cart
    ? db.prepare('SELECT count(*) AS n FROM shop_cart_items WHERE cart_id=?').get(cart).n : 0;
  if (!cart || cartCount === 0) throw fail('Cart is empty', '22023');

  const store = db.prepare(`SELECT 1 FROM merchants WHERE id=? AND vertical='shop'
    AND is_active=1 AND status='active' AND accepting_orders=1`).get(merchant);
  if (!store) throw fail('Store unavailable', '22023');

  const seen = new Set();
  for (const line of lines) {
    const key = `${line.product_id}|${blank(line.variant_id) || ''}`;
    if (seen.has(key)) throw fail('Duplicate product/variant line', '22023');
    seen.add(key);
  }
  if (lines.length !== cartCount) throw fail('Cart changed; reload checkout', '22023');

  const sorted = [...lines].sort((a, b) => {
    const k = (l) => `${l.product_id || ''}|${l.variant_id || ''}`;
    return k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0;
  });
  const getProduct = db.prepare('SELECT * FROM products WHERE id=?');
  const getVariant = db.prepare('SELECT * FROM product_variants WHERE id=?');
  const cartLine = db.prepare(`SELECT 1 FROM shop_cart_items WHERE cart_id=? AND product_id=?
    AND variant_id IS ? AND quantity=?`);
  const bumpProduct = db.prepare('UPDATE products SET stock_quantity=stock_quantity-? WHERE id=?');
  const bumpVariant = db.prepare('UPDATE product_variants SET stock_quantity=stock_quantity-? WHERE id=?');

  for (const line of sorted) {
    const pid = blank(line.product_id);
    const vid = blank(line.variant_id);
    const qty = Number(line.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 10000) throw fail('Invalid quantity', '22023');
    if (!cartLine.get(cart, pid, vid, qty)) throw fail('Cart changed; reload checkout', '22023');
    const p = getProduct.get(pid);
    if (!p || p.merchant_id !== merchant || !p.is_available) {
      throw fail('Product unavailable or belongs to another store', '22023');
    }
    let v = null;
    if (vid) {
      v = getVariant.get(vid);
      if (!v || v.product_id !== pid || !v.is_available) {
        throw fail('Variant unavailable or belongs to another product', '22023');
      }
    }
    const expected = vid ? (v.price ?? p.price) : p.price;
    if (num(line.unit_price) === null || !sameMoney(line.unit_price, expected)) {
      throw fail('Price changed; reload checkout', '22023');
    }
    if (p.track_stock) {
      const available = vid ? v.stock_quantity : p.stock_quantity;
      if (available < qty) {
        throw fail('Insufficient stock', 'SM001', JSON.stringify({
          failure_reason: 'out_of_stock', product: p.name, requested: qty, available,
        }));
      }
      if (vid) bumpVariant.run(qty, vid); else bumpProduct.run(qty, pid);
    }
  }

  const created = db.prepare(`INSERT INTO shop_orders(customer_id,merchant_id,subtotal,delivery_fee,
    delivery_surcharge,driver_fee,driver_fee_rate,platform_margin_total,vat_amount,vat_rate,total,
    distance_km,delivery_address,delivery_lat,delivery_lng,delivery_street,delivery_building,
    contact_phone,payment_method,stock_reserved_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    RETURNING id,order_code,subtotal,delivery_fee,vat_amount,platform_margin_total,total`).get(
    customer, merchant, num(order.subtotal), num(order.delivery_fee),
    num(order.delivery_surcharge) ?? 0, num(order.driver_fee) ?? 0, num(order.driver_fee_rate) ?? 0.9,
    num(order.platform_margin_total), num(order.vat_amount), num(order.vat_rate),
    asChecked(num(order.total), checkedTotal(order.subtotal, order.delivery_fee, order.vat_amount)),
    num(order.distance_km), order.delivery_address ?? null, num(order.delivery_lat),
    num(order.delivery_lng), blank(order.delivery_street), blank(order.delivery_building),
    blank(order.contact_phone), order.payment_method ?? null, nowIso(),
  );

  const trackStock = db.prepare('SELECT track_stock FROM products WHERE id=?');
  const insertItem = db.prepare(`INSERT INTO shop_order_items(order_id,product_id,variant_id,
    name_snapshot,variant_label_snapshot,sku_snapshot,unit_price,quantity,reserved_qty,line_total,
    margin_per_item,margin_total) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (const line of lines) {
    const qty = Number(line.quantity);
    const reserved = trackStock.get(line.product_id)?.track_stock ? qty : 0;
    insertItem.run(created.id, line.product_id, blank(line.variant_id), line.name_snapshot ?? null,
      blank(line.variant_label_snapshot), blank(line.sku_snapshot), num(line.unit_price), qty, reserved,
      asChecked(num(line.line_total), checkedLine(line.unit_price, qty)), num(line.margin_per_item),
      asChecked(num(line.margin_total), checkedLine(line.margin_per_item, qty)));
  }
  const sums = db.prepare(`SELECT sum(line_total) AS lt, sum(margin_total) AS mt
    FROM shop_order_items WHERE order_id=?`).get(created.id);
  if (!sameMoney(created.subtotal, sums.lt) || !sameMoney(created.platform_margin_total, sums.mt)
    || !sameMoney(created.total, created.subtotal + created.delivery_fee + created.vat_amount)) {
    throw fail('Inconsistent order totals', '23514');
  }
  db.prepare('DELETE FROM shop_cart_items WHERE cart_id=?').run(cart);
  return { order_id: created.id, order_code: created.order_code };
}

function shopReleaseStock(db, orderId) {
  const order = db.prepare('SELECT id,status,stock_released_at FROM shop_orders WHERE id=?').get(orderId);
  if (!order) return { released: false, reason: 'order_not_found' };
  if (order.stock_released_at) return { released: false, reason: 'already_released' };
  if (!['cancelled', 'rejected'].includes(order.status)) {
    return { released: false, reason: 'order_not_cancelled' };
  }
  const items = db.prepare(`SELECT product_id,variant_id,reserved_qty FROM shop_order_items
    WHERE order_id=? AND reserved_qty>0 ORDER BY product_id,variant_id`).all(order.id);
  for (const item of items) {
    const result = item.variant_id
      ? db.prepare('UPDATE product_variants SET stock_quantity=stock_quantity+? WHERE id=?')
        .run(item.reserved_qty, item.variant_id)
      : db.prepare('UPDATE products SET stock_quantity=stock_quantity+? WHERE id=?')
        .run(item.reserved_qty, item.product_id);
    if (result.changes === 0) throw fail('Reserved inventory missing', '23503');
  }
  db.prepare('UPDATE shop_orders SET stock_released_at=? WHERE id=?').run(nowIso(), order.id);
  return { released: true };
}

function setDefaultPaymentMethod(db, userId, methodId) {
  if (!db.prepare('SELECT 1 FROM profiles WHERE id=?').get(userId)) return false;
  if (!db.prepare(`SELECT 1 FROM saved_payment_methods WHERE id=? AND user_id=?
    AND deleted_at IS NULL`).get(methodId, userId)) return false;
  db.prepare('UPDATE saved_payment_methods SET is_default=0 WHERE user_id=? AND is_default=1').run(userId);
  db.prepare('UPDATE saved_payment_methods SET is_default=1 WHERE id=?').run(methodId);
  return true;
}

function prune(table, column, defaultDays) {
  return (db, keepDays = defaultDays) => {
    if (keepDays === null || keepDays === undefined || Number(keepDays) < 1) {
      throw new Error('keep_days must be positive');
    }
    const cutoff = new Date(Date.now() - Number(keepDays) * 86400000).toISOString();
    return db.prepare(`DELETE FROM ${table} WHERE ${column} < ?`).run(cutoff).changes;
  };
}

function deleteAccountPii(db, userId) {
  const profile = db.prepare('SELECT role FROM profiles WHERE id=?').get(userId);
  if (!profile) return false;
  if (!['passenger', 'driver'].includes(profile.role)) throw new Error('Account requires admin handover');
  const open = (sql) => !!db.prepare(sql).get(userId, userId);
  const unfinished = open(`SELECT 1 FROM bookings WHERE (user_id=? OR assigned_driver_id=?)
      AND booking_status NOT IN ('completed','cancelled')`)
    || !!db.prepare(`SELECT 1 FROM orders WHERE customer_id=?
      AND status NOT IN ('delivered','cancelled','rejected')`).get(userId)
    || !!db.prepare(`SELECT 1 FROM shop_orders WHERE customer_id=?
      AND status NOT IN ('delivered','cancelled','rejected')`).get(userId)
    || !!db.prepare(`SELECT 1 FROM deliveries WHERE driver_id=?
      AND status NOT IN ('delivered','cancelled')`).get(userId)
    || !!db.prepare(`SELECT 1 FROM shop_deliveries WHERE driver_id=?
      AND status NOT IN ('delivered','cancelled')`).get(userId);
  if (unfinished) throw new Error('Account has unfinished work');
  const run = (sql) => db.prepare(sql).run(userId);
  run(`UPDATE bookings SET passenger_name='Deleted account',passenger_mobile=NULL,
    passenger_whatsapp=NULL,passenger_email=NULL,pickup_address='Deleted',dropoff_address='Deleted',
    pickup_street=NULL,pickup_building=NULL,dropoff_street=NULL,dropoff_building=NULL,
    pickup_lat=NULL,pickup_lng=NULL,dropoff_lat=NULL,dropoff_lng=NULL,notes=NULL WHERE user_id=?`);
  for (const table of ['orders', 'shop_orders']) {
    run(`UPDATE ${table} SET delivery_address='Deleted',delivery_street=NULL,delivery_building=NULL,
      delivery_lat=NULL,delivery_lng=NULL,contact_phone=NULL WHERE customer_id=?`);
  }
  run('UPDATE error_logs SET user_email=NULL,ip=NULL,user_agent=NULL WHERE user_id=?');
  run('DELETE FROM device_push_tokens WHERE user_id=?');
  run('DELETE FROM saved_payment_methods WHERE user_id=?');
  run('DELETE FROM payment_customers WHERE user_id=?');
  return true;
}

module.exports = {
  shop_place_order: shopPlaceOrder,
  shop_release_stock: shopReleaseStock,
  set_default_payment_method: setDefaultPaymentMethod,
  prune_error_logs: prune('error_logs', 'occurred_at', 90),
  prune_admin_login_events: prune('admin_login_events', 'occurred_at', 365),
  delete_account_pii: deleteAccountPii,
};
