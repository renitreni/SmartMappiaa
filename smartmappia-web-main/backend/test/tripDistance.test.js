'use strict';

// Runs against a real SQLite file, because the live site uses one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let hasSqlite = true;
try { require('node:sqlite'); } catch { hasSqlite = false; }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-km-'));
process.env.SQLITE_DRIVER = 'node';
process.env.SQLITE_PATH = path.join(dir, 'test.db');
process.env.MAPBOX_ACCESS_TOKEN = 'test-token';

const HERE = { lat: 24.70, lng: 46.70 };
const STORE = { lat: 24.72, lng: 46.70 };
const HOME = { lat: 24.78, lng: 46.70 };

// Straight up the map: a road lookup answers 1.5 times the straight line.
const roads = { lookups: 0, fail: false, hang: false };
global.fetch = async (url) => {
  roads.lookups += 1;
  if (roads.hang) return new Promise(() => {});
  if (roads.fail) return { ok: false, status: 500, text: async () => 'down' };
  const [a, b] = String(url).split('driving/')[1].split('?')[0].split(';').map((p) => Number(p.split(',')[1]));
  return { ok: true, json: async () => ({ routes: [{ geometry: 'x', distance: Math.abs(a - b) * 111195 * 1.5, duration: 60 }] }) };
};

const {
  tripDistance, tripDistances, saveJobDistance, savedTrip, point, _clearTripCache,
} = require('../lib/tripDistance');

const job = (code = 'FD-1', extra) => ({ kind: 'food', code, pickup: STORE, dropoff: HOME, ...extra });
const reset = () => { _clearTripCache(); Object.assign(roads, { lookups: 0, fail: false, hang: false }); };
test.beforeEach(reset);
const call = async (handler, req) => {
  const out = { status: 200 };
  const res = { status(code) { out.status = code; return res; }, json(body) { out.body = body; return res; } };
  await handler({ params: {}, query: {}, body: {}, role: 'driver', ...req }, res);
  return out;
};
const until = async (read) => {
  for (let i = 0; i < 100; i += 1) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('never happened');
};

test('both parts are road km and add up', async () => {
  const trip = await tripDistance(job(), 'd1', HERE);
  assert.deepEqual(trip, { toPickupKm: 3.3, tripKm: 10, totalKm: 13.3, approximate: false });
});

test('the same offer asked again costs nothing, and the trip is shared by drivers', async () => {
  await Promise.all([tripDistance(job(), 'd1', HERE), tripDistance(job(), 'd1', HERE)]);
  await tripDistance(job(), 'd1', { lat: HERE.lat + 0.002, lng: HERE.lng }); // 200 m on
  assert.equal(roads.lookups, 2);
  await tripDistance(job(), 'd2', HERE); // only their own way to the store
  assert.equal(roads.lookups, 3);
  await tripDistance(job(), 'd1', { lat: HERE.lat + 0.01, lng: HERE.lng }); // 1 km on
  assert.equal(roads.lookups, 4);
});

test('a failed lookup gives the straight line, marked as approximate', async (t) => {
  t.mock.method(console, 'error', () => {});
  roads.fail = true;
  assert.deepEqual(await tripDistance(job(), 'd1', HERE), { toPickupKm: 2.2, tripKm: 6.7, totalKm: 8.9, approximate: true });
});

test('a slow map service does not hold the offer back', async () => {
  roads.hang = true;
  const started = Date.now();
  assert.equal((await tripDistance(job(), 'd1', HERE)).approximate, true);
  assert.ok(Date.now() - started < 2500);
});

test('a missing pin shows nothing instead of a wrong number', async () => {
  assert.equal(point(null, null), null);
  assert.equal(point('', ''), null);
  assert.deepEqual(point('24.7', '46.7'), { lat: 24.7, lng: 46.7 });
  assert.equal(await tripDistance(job('a', { pickup: null }), 'd1', HERE), null);
  assert.deepEqual(await tripDistance(job('b', { dropoff: null }), 'd1', HERE),
    { toPickupKm: 3.3, tripKm: null, totalKm: null, approximate: false });
  assert.deepEqual(await tripDistance(job('c'), 'd1', null),
    { toPickupKm: null, tripKm: 10, totalKm: null, approximate: false });
});

test('a long list only looks up the nearest jobs', async () => {
  const jobs = Array.from({ length: 30 }, (_, i) => job(`FD-${i}`));
  const trips = await tripDistances(jobs, 'd1', HERE);
  assert.equal(roads.lookups, 10);
  assert.equal(trips[0].approximate, false);
  assert.deepEqual(trips[29], { toPickupKm: 2.2, tripKm: 6.7, totalKm: 8.9, approximate: true });
});

test('from the offer to the finished job', { skip: !hasSqlite && 'needs Node 22 or later' }, async (t) => {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/migrate.js')], { env: process.env, stdio: 'pipe' });
  const database = require('../lib/database/pool');
  const dispatch = require('../controllers/driverDispatchController');
  const driver = require('../controllers/driverController');
  const admin = require('../controllers/adminController');
  const { jobDetails, driverRecord } = require('../lib/driverPay');
  t.after(async () => {
    await database.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  t.beforeEach(reset);
  const q = async (sql, values) => (await database.query(sql, values)).rows;
  const saved = (code, id) => q('SELECT * FROM public.job_distances WHERE code=$1 AND driver_id=$2', [code, id]);

  for (const [id, role] of [['cust', 'passenger'], ['joel', 'driver'], ['ana', 'driver'], ['boss', 'admin']]) {
    await q('INSERT INTO public.app_users(id,email,password_hash) VALUES($1,$2,$3)', [id, `${id}@example.com`, 'x']);
    await q('INSERT INTO public.profiles(id,email,full_name,role,driver_approved) VALUES($1,$2,$1,$3,true)', [id, `${id}@example.com`, role]);
  }
  await q('INSERT INTO public.driver_locations(driver_id,lat,lng) VALUES($1,$2,$3)', ['joel', HERE.lat, HERE.lng]);
  await q('INSERT INTO public.driver_locations(driver_id,lat,lng) VALUES($1,$2,$3)', ['ana', 24.71, 46.70]);
  await q("INSERT INTO public.merchants(id,name,lat,lng) VALUES('m1','Tianlala',$1,$2)", [STORE.lat, STORE.lng]);
  await q("INSERT INTO public.merchants(id,name,vertical,lat,lng) VALUES('s1','Shop','shop',$1,$2)", [STORE.lat, STORE.lng]);

  const order = async (kind, n) => {
    const shop = kind === 'shop';
    const code = `${shop ? 'SH' : 'FD'}-${n}`;
    await q(`INSERT INTO public.${shop ? 'shop_orders' : 'orders'}(id,order_code,customer_id,merchant_id,subtotal,delivery_fee,
      driver_fee,vat_amount,total,delivery_address,delivery_lat,delivery_lng,distance_km,status,payment_status,payment_method)
      VALUES($1,$2,'cust',$3,100,10,9,15,125,'x',$4,$5,6.67,'accepted','paid','stcpay')`,
    [code, code, shop ? 's1' : 'm1', HOME.lat, HOME.lng]);
    await q(`INSERT INTO public.${shop ? 'shop_deliveries' : 'deliveries'}(order_id,status) VALUES($1,'open')`, [code]);
    return code;
  };
  const booking = async (n) => {
    const code = `SM-${n}`;
    await q(`INSERT INTO public.bookings(id,booking_code,user_id,trip_type,pickup_address,dropoff_address,pickup_datetime,
      pickup_lat,pickup_lng,dropoff_lat,dropoff_lng,fare_amount,vat_amount,total_amount,payment_method,payment_status,booking_status)
      VALUES($1,$1,'cust','house_to_airport','a','b',now(),$2,$3,$4,$5,100,15,115,'stcpay_manual','verified','confirmed')`,
    [code, STORE.lat, STORE.lng, HOME.lat, HOME.lng]);
    return code;
  };
  const full = { toPickupKm: 3.3, tripKm: 10, totalKm: 13.3, approximate: false };
  const joel = { driverId: 'joel', profile: { service_types: ['pick_drop', 'food', 'shop'] } };

  for (const [kind, column] of [['food', 'order_id'], ['shop', 'shop_order_id'], ['ride', 'booking_id']]) {
    await t.test(`${kind}: offered, accepted, in progress and finished all show the same km`, async () => {
      const code = kind === 'ride' ? await booking(1) : await order(kind, 1);
      await q(`INSERT INTO public.dispatch_offers(id,driver_id,${column},status,round,distance_km,expires_at)
        VALUES($1,'joel',$2,'pending',1,2.2,$3)`, [`offer-${kind}`, code, new Date(Date.now() + 30000)]);
      const { offers } = (await call(dispatch.listOffers, joel)).body;
      assert.deepEqual([offers[0].kind, offers[0].trip], [kind, full]);

      assert.equal((await call(dispatch.acceptOffer, { ...joel, params: { id: `offer-${kind}` } })).status, 200);
      await until(async () => (await saved(code, 'joel')).length);
      assert.equal(roads.lookups, 2, 'accepting reuses what the offer already looked up');

      // Driving on does not change the numbers.
      await q('INSERT INTO public.driver_locations(driver_id,lat,lng,recorded_at) VALUES($1,$2,$3,$4)',
        ['joel', HOME.lat, HOME.lng, new Date(Date.now() + 1000)]);
      if (kind === 'ride') {
        const { rides } = (await call(driver.listMyRides, joel)).body;
        assert.deepEqual(rides[0].trip, full);
        assert.equal(rides[0].to_pickup_km, undefined);
        await q(`INSERT INTO public.ledger_entries(booking_id,driver_id,gross_fare,platform_commission,manual_payment_fee,
          driver_gross,driver_net,platform_net,payout_status) VALUES($1,'joel',100,20,0,100,80,20,'pending')`, [code]);
      } else {
        const { active } = (await call(dispatch.listMyDeliveries, joel)).body;
        assert.deepEqual(active.find((d) => d.orderCode === code).trip, full);
        await q(`UPDATE public.${kind === 'shop' ? 'shop_orders' : 'orders'} SET status='delivered' WHERE id=$1`, [code]);
        await q(`UPDATE public.${kind === 'shop' ? 'shop_deliveries' : 'deliveries'} SET status='delivered' WHERE order_id=$1`, [code]);
      }
      const done = await jobDetails('joel', kind, code);
      assert.deepEqual(done.trip, full);
      assert.equal(done.earned, kind === 'ride' ? 80 : 9);
      await q("DELETE FROM public.driver_locations WHERE driver_id='joel' AND lat=$1", [HOME.lat]);
    });
  }

  await t.test('the open lists show the trip too', async () => {
    const code = await order('food', 2);
    const ride = await booking(2);
    const at = { ...joel, query: HERE };
    const { deliveries } = (await call(dispatch.listOpenDeliveries, at)).body;
    assert.deepEqual(deliveries.find((d) => d.orderCode === code).trip, full);
    const { rides } = (await call(driver.listAvailableRides, at)).body;
    assert.deepEqual(rides.find((r) => r.booking_code === ride).trip, full);

    // The page has just opened and does not know where the phone is yet.
    const early = (await call(dispatch.listOpenDeliveries, joel)).body.deliveries;
    assert.deepEqual(early.find((d) => d.orderCode === code).trip, full);
  });

  await t.test('a job passed on keeps each driver\'s own way to the pickup', async () => {
    await saveJobDistance('food', 'FD-2', 'joel');
    await saveJobDistance('food', 'FD-2', 'ana');
    assert.equal(savedTrip({ ...(await saved('FD-2', 'joel'))[0], km_approximate: 0 }).totalKm, 13.3);
    assert.equal(savedTrip({ ...(await saved('FD-2', 'ana'))[0], km_approximate: 0 }).totalKm, 11.7);
  });

  await t.test('a driver assigned by an admin gets the km as well', async () => {
    const res = await call(admin.assignDriver, { adminId: 'boss', params: { bookingCode: 'SM-2' }, body: { driver_id: 'ana' } });
    assert.equal(res.status, 200);
    const [row] = await until(async () => { const r = await saved('SM-2', 'ana'); return r.length ? r : null; });
    assert.equal(Number(row.trip_km), 10);
  });

  await t.test('nobody\'s price or pay changed', async () => {
    const rows = await q("SELECT total,delivery_fee,driver_fee,distance_km FROM public.orders WHERE id='FD-1'");
    assert.deepEqual(Object.values(rows[0]).map(Number), [125, 10, 9, 6.67]);
    assert.equal((await driverRecord('joel', 0)).summary.earned, 98);
  });

  await t.test('a job from before this was kept still opens', async () => {
    await q("DELETE FROM public.job_distances WHERE code='FD-1'");
    const old = await jobDetails('joel', 'food', 'FD-1');
    assert.deepEqual([old.trip, old.distanceKm], [null, 6.67]);
  });
});
