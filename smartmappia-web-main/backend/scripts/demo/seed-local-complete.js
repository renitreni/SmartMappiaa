'use strict';

// =====================================================================
// LOCAL DEV / DEMO COMPLETE SEEDER
// Idempotent: populates admin, driver, merchants, restaurants + menus,
// stores + products, demo customers, and sample bookings so every portal
// (Landing, Food, Shop, Pick & Drop, Driver, Merchant, Admin) has live data.
//
// Usage:
//   npm run seed:local
//   The demo logins get a new random password each run, printed at the end.
//   Set LOCAL_SEED_PASSWORD (12 characters or more) to choose your own.
// =====================================================================
require('dotenv').config();
const crypto = require('node:crypto');
const database = require('../../lib/database/pool');
const { seedAccount } = require('../lib/seedAccount');
const { requireSeedPassword } = require('../lib/seedPassword');
const { insertRow, insertRows, DEMO_TAG } = require('./_demo-lib');

const DEMO_PASS = process.env.LOCAL_SEED_PASSWORD
  ? requireSeedPassword('LOCAL_SEED_PASSWORD')
  : crypto.randomBytes(12).toString('base64url');

async function ensureHours(merchantId) {
  for (let weekday = 0; weekday <= 6; weekday += 1) {
    await database.query(
      `INSERT INTO public.merchant_hours (merchant_id, weekday, opens_at, closes_at)
       VALUES ($1, $2, '00:00:00', '23:59:00')
       ON CONFLICT (merchant_id, weekday, opens_at) DO NOTHING`,
      [merchantId, weekday],
    );
  }
}

async function ensureMerchant(spec) {
  const { rows: existing } = await database.query(
    `SELECT id FROM public.merchants WHERE name = $1 LIMIT 1`,
    [spec.name],
  );
  if (existing[0]?.id) {
    await database.query(
      `UPDATE public.merchants
          SET owner_id = COALESCE(owner_id, $2),
              vertical = $3,
              cuisine_type = $4,
              description = $5,
              logo_url = $6,
              address = $7,
              lat = $8,
              lng = $9,
              is_active = true,
              status = 'active',
              accepting_orders = true,
              is_featured = $10,
              badge = $11
        WHERE id = $1`,
      [
        existing[0].id,
        spec.owner_id || null,
        spec.vertical,
        spec.cuisine_type || null,
        spec.description || null,
        spec.logo_url || null,
        spec.address || 'Riyadh, Saudi Arabia',
        spec.lat ?? 24.7136,
        spec.lng ?? 46.6753,
        Boolean(spec.is_featured),
        spec.badge || null,
      ],
    );
    await ensureHours(existing[0].id);
    return existing[0].id;
  }

  const { rows: created } = await database.query(
    `INSERT INTO public.merchants
       (owner_id, vertical, name, cuisine_type, description, logo_url, address, lat, lng,
        service_radius_km, is_active, status, accepting_orders, is_featured, badge)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,15,true,'active',true,$10,$11)
     RETURNING id`,
    [
      spec.owner_id || null,
      spec.vertical,
      spec.name,
      spec.cuisine_type || null,
      spec.description || null,
      spec.logo_url || null,
      spec.address || 'Riyadh, Saudi Arabia',
      spec.lat ?? 24.7136,
      spec.lng ?? 46.6753,
      Boolean(spec.is_featured),
      spec.badge || null,
    ],
  );
  await ensureHours(created[0].id);
  return created[0].id;
}

async function ensureMenuCategory(merchantId, name, sortOrder) {
  const { rows } = await database.query(
    `SELECT id FROM public.menu_categories WHERE merchant_id = $1 AND name = $2 LIMIT 1`,
    [merchantId, name],
  );
  if (rows[0]?.id) return rows[0].id;
  const { rows: created } = await database.query(
    `INSERT INTO public.menu_categories (merchant_id, name, sort_order, is_active)
     VALUES ($1, $2, $3, true) RETURNING id`,
    [merchantId, name, sortOrder],
  );
  return created[0].id;
}

async function ensureMenuItem(merchantId, categoryId, item) {
  const { rows } = await database.query(
    `SELECT id FROM public.menu_items WHERE merchant_id = $1 AND name = $2 LIMIT 1`,
    [merchantId, item.name],
  );
  if (rows[0]?.id) return rows[0].id;
  const { rows: created } = await database.query(
    `INSERT INTO public.menu_items
       (merchant_id, category_id, name, description, price, net_price, is_available, item_type, size_options)
     VALUES ($1,$2,$3,$4,$5,$6,true,$7,$8)
     RETURNING id`,
    [
      merchantId,
      categoryId,
      item.name,
      item.description || null,
      item.price,
      item.net_price || Math.max(1, item.price - 5),
      item.item_type || 'meal_package',
      item.size_options ? JSON.stringify(item.size_options) : null,
    ],
  );
  return created[0].id;
}

async function ensureProductCategory(merchantId, name, sortOrder) {
  const { rows } = await database.query(
    `SELECT id FROM public.product_categories WHERE merchant_id = $1 AND name = $2 LIMIT 1`,
    [merchantId, name],
  );
  if (rows[0]?.id) return rows[0].id;
  const { rows: created } = await database.query(
    `INSERT INTO public.product_categories (merchant_id, name, sort_order, is_active)
     VALUES ($1, $2, $3, true) RETURNING id`,
    [merchantId, name, sortOrder],
  );
  return created[0].id;
}

async function ensureProduct(merchantId, categoryId, prod) {
  const { rows } = await database.query(
    `SELECT id FROM public.products WHERE merchant_id = $1 AND name = $2 LIMIT 1`,
    [merchantId, prod.name],
  );
  if (rows[0]?.id) return rows[0].id;
  const { rows: created } = await database.query(
    `INSERT INTO public.products
       (merchant_id, category_id, name, description, price, net_price, is_available, brand, unit, stock_quantity, low_stock_threshold, track_stock)
     VALUES ($1,$2,$3,$4,$5,$6,true,$7,$8,$9,5,true)
     RETURNING id`,
    [
      merchantId,
      categoryId,
      prod.name,
      prod.description || null,
      prod.price,
      prod.net_price || Math.max(1, prod.price - 4),
      prod.brand || null,
      prod.unit || '1 pc',
      prod.stock_quantity ?? 50,
    ],
  );
  return created[0].id;
}

async function run() {
  console.log('Seeding local Smart Mappia accounts and catalog...\n');

  // 1. Core accounts
  const admin = await seedAccount({
    email: 'admin@smartmappia.com',
    password: DEMO_PASS,
    profile: { role: 'admin', full_name: 'Smart Mappia Admin', driver_approved: true },
  });

  const driver = await seedAccount({
    email: 'driver1@smartmappia.com',
    password: DEMO_PASS,
    profile: {
      role: 'driver',
      full_name: 'Ahmed Al-Qahtani (Driver)',
      whatsapp_number: '+966512345678',
      driver_approved: true,
    },
  });

  const foodMerchantUser = await seedAccount({
    email: 'merchant.food@smartmappia.com',
    password: DEMO_PASS,
    profile: {
      role: 'merchant',
      full_name: 'Ka Inasal Manager',
      whatsapp_number: '+966511112222',
    },
  });

  const shopMerchantUser = await seedAccount({
    email: 'merchant.shop@smartmappia.com',
    password: DEMO_PASS,
    profile: {
      role: 'merchant',
      full_name: 'Al Wafa Store Manager',
      whatsapp_number: '+966511113333',
    },
  });

  const customer = await seedAccount({
    email: 'demo.customer1@smartmappia.com',
    password: DEMO_PASS,
    profile: {
      role: 'passenger',
      full_name: 'Sara Alotaibi',
      whatsapp_number: '+966501234567',
      address: 'Al Olaya, Riyadh',
    },
  });

  // 2. Restaurants + Menus
  const kaInasalId = await ensureMerchant({
    owner_id: foodMerchantUser.id,
    vertical: 'food',
    name: 'Ka Inasal Riyadh',
    cuisine_type: 'Filipino Grill',
    description: 'Authentic charcoal-grilled chicken inasal, garlic rice, and classic Pinoy favorites.',
    logo_url: '/brands/ka-inasal.png',
    address: 'Al Olaya, Riyadh',
    lat: 24.6913,
    lng: 46.6852,
    is_featured: true,
    badge: 'popular',
  });

  const grillCat = await ensureMenuCategory(kaInasalId, 'Grilled Meals', 1);
  const drinksCat = await ensureMenuCategory(kaInasalId, 'Coolers & Drinks', 2);
  await ensureMenuItem(kaInasalId, grillCat, {
    name: 'Pecho Chicken Inasal Meal',
    description: 'Charcoal-grilled chicken breast quarter with garlic rice and atchara.',
    price: 34,
    net_price: 29,
  });
  await ensureMenuItem(kaInasalId, grillCat, {
    name: 'Paa Chicken Inasal Meal',
    description: 'Juicy leg quarter marinated in calamansi & lemongrass with rice.',
    price: 32,
    net_price: 27,
  });
  await ensureMenuItem(kaInasalId, grillCat, {
    name: 'Beef Tapa Silog',
    description: 'Tender cured beef tapa with garlic fried rice and sunny-side egg.',
    price: 36,
    net_price: 30,
  });
  await ensureMenuItem(kaInasalId, drinksCat, {
    name: 'Calamansi Iced Tea',
    description: 'Fresh house-brewed iced tea with calamansi.',
    price: 12,
    net_price: 9,
    item_type: 'drink_dessert_addon',
    size_options: [
      { id: 'medium', label: 'Medium', price: 12, enabled: true },
      { id: 'large', label: 'Large', price: 17, enabled: true },
    ],
  });

  const kuysId = await ensureMerchant({
    vertical: 'food',
    name: 'Kuys Kitchen',
    cuisine_type: 'Filipino',
    description: 'Comfort silogs, pancit canton, and sizzling plates made fresh to order.',
    logo_url: '/brands/kuys.png',
    address: 'Al Malqa, Riyadh',
    lat: 24.8175,
    lng: 46.6168,
    is_featured: true,
    badge: 'featured',
  });
  const kuysCat = await ensureMenuCategory(kuysId, 'Bestsellers', 1);
  await ensureMenuItem(kuysId, kuysCat, {
    name: 'Special Pancit Canton Bilao',
    description: 'Stir-fried noodles loaded with chicken, shrimp, and crisp vegetables.',
    price: 45,
    net_price: 38,
  });
  await ensureMenuItem(kuysId, kuysCat, {
    name: 'Crispy Chicken Sisig Rice Bowl',
    description: 'Sizzling chopped crispy chicken topped with chili and calamansi.',
    price: 31,
    net_price: 26,
  });

  const alingMariasId = await ensureMerchant({
    vertical: 'food',
    name: "Aling Maria's Specialties",
    cuisine_type: 'Filipino',
    description: '100% all natural, finest quality ingredients — food crafted, made with love.',
    logo_url: '/brands/aling-marias.png',
    address: 'Hittin, Riyadh',
    lat: 24.795,
    lng: 46.614,
    is_featured: true,
    badge: 'new',
  });
  const mariaCat = await ensureMenuCategory(alingMariasId, 'Home Specialties', 1);
  await ensureMenuItem(alingMariasId, mariaCat, {
    name: 'Kare-Kare Beef Feast',
    description: 'Rich peanut stew with tender beef and seasonal vegetables.',
    price: 48,
    net_price: 41,
  });

  // 3. Ecommerce Stores + Products
  const alWafaId = await ensureMerchant({
    owner_id: shopMerchantUser.id,
    vertical: 'shop',
    name: 'Al Wafa Hypermarket',
    cuisine_type: 'Groceries',
    description: 'Daily groceries, pantry staples, snacks, and household essentials.',
    logo_url: '/brands/al-wafa-hypermarket.png',
    address: 'Al Rawdah, Riyadh',
    lat: 24.753,
    lng: 46.7713,
    is_featured: true,
    badge: 'popular',
  });
  const pantryCat = await ensureProductCategory(alWafaId, 'Pantry & Rice', 1);
  const bevCat = await ensureProductCategory(alWafaId, 'Beverages & Snacks', 2);
  await ensureProduct(alWafaId, pantryCat, {
    name: 'Jasmine Fragrant Rice 5kg',
    description: 'Premium long-grain jasmine rice.',
    brand: 'Al Wafa Select',
    unit: '5 kg',
    price: 38,
    net_price: 33,
    stock_quantity: 40,
  });
  await ensureProduct(alWafaId, pantryCat, {
    name: 'Pure Olive Oil 1L',
    description: 'Cold-pressed extra virgin olive oil.',
    brand: 'Al Wafa Select',
    unit: '1 L',
    price: 42,
    net_price: 36,
    stock_quantity: 35,
  });
  await ensureProduct(alWafaId, bevCat, {
    name: 'Sparkling Water 6-Pack',
    description: 'Refreshing mineral sparkling water.',
    brand: 'Oasis',
    unit: '6 x 330ml',
    price: 18,
    net_price: 14,
    stock_quantity: 60,
  });

  const pinasMartId = await ensureMerchant({
    vertical: 'shop',
    name: 'Pinas Supermarket',
    cuisine_type: 'Asian Groceries',
    description: 'Your favorite Filipino sauces, noodles, snacks, and specialty goods.',
    logo_url: '/brands/pinas-supermarket.png',
    address: 'Al Olaya, Riyadh',
    lat: 24.695,
    lng: 46.688,
    is_featured: true,
    badge: 'featured',
  });
  const pinasCat = await ensureProductCategory(pinasMartId, 'Filipino Staples', 1);
  await ensureProduct(pinasMartId, pinasCat, {
    name: 'Classic Soy Sauce & Vinegar Twin Pack',
    description: 'Essential adobo & dipping sauce bundle.',
    brand: 'Pinas',
    unit: '2 x 1L',
    price: 24,
    net_price: 19,
    stock_quantity: 45,
  });
  await ensureProduct(pinasMartId, pinasCat, {
    name: 'Instant Pancit Canton Variety Pack (6pcs)',
    description: 'Assorted calamansi, chili-mansi, and original flavors.',
    brand: 'Pinas',
    unit: '6 pack',
    price: 19,
    net_price: 15,
    stock_quantity: 80,
  });

  // 4. Live driver GPS + 1 demo ride in progress (if none exists yet)
  await database.query(
    `INSERT INTO public.driver_locations (driver_id, lat, lng, accuracy_meters)
     VALUES ($1, 24.72, 46.69, 10)`,
    [driver.id],
  );

  const { rows: existingDemo } = await database.query(
    `SELECT booking_code FROM public.bookings WHERE notes = $1 LIMIT 1`,
    [DEMO_TAG],
  );
  let demoCode = existingDemo[0]?.booking_code || null;
  if (!demoCode) {
    const now = Date.now();
    const booking = await insertRow('bookings', {
      user_id: customer.id,
      assigned_driver_id: driver.id,
      trip_type: 'house_to_airport',
      airport_terminal: 'King Khalid Intl — Terminal 1',
      pickup_address: 'Al Olaya, Riyadh',
      pickup_lat: 24.6913,
      pickup_lng: 46.6852,
      dropoff_address: 'King Khalid Intl — Terminal 1',
      dropoff_lat: 24.9576,
      dropoff_lng: 46.7012,
      pickup_datetime: new Date(now + 3600000).toISOString(),
      passenger_name: 'Sara Alotaibi',
      passenger_whatsapp: '+966501234567',
      passenger_email: 'demo.customer1@smartmappia.com',
      fare_amount: 103.75,
      total_amount: 119.31,
      vat_amount: 15.56,
      currency: 'SAR',
      payment_method: 'stcpay',
      payment_status: 'verified',
      booking_status: 'driver_on_the_way',
      driver_ride_status: 'on_the_way',
      verification_mode: 'test_auto',
      confirmed_at: new Date(now).toISOString(),
      notes: DEMO_TAG,
    });
    demoCode = booking.booking_code;
    await insertRows('tracking_events', [
      { booking_id: booking.id, event_type: 'booking_created', title: 'Booking created', message: 'Booking created and awaiting payment.' },
      { booking_id: booking.id, event_type: 'payment_verified', title: 'Payment verified', message: 'Payment confirmed.' },
      { booking_id: booking.id, event_type: 'driver_on_the_way', title: 'Driver on the way', message: 'Ahmed is heading to your pickup location.' },
    ]);
  }

  console.log('✅ Local seed complete!');
  console.log('   Admin          : admin@smartmappia.com         /', DEMO_PASS);
  console.log('   Driver         : driver1@smartmappia.com       /', DEMO_PASS);
  console.log('   Food Merchant  : merchant.food@smartmappia.com /', DEMO_PASS);
  console.log('   Shop Merchant  : merchant.shop@smartmappia.com /', DEMO_PASS);
  console.log('   Customer       : demo.customer1@smartmappia.com/', DEMO_PASS);
  console.log('   Live Ride Code :', demoCode, '-> /track/' + demoCode);
  void admin;
}

run()
  .catch((err) => {
    console.error('seed-local-complete failed:', err.message || err);
    process.exitCode = 1;
  })
  .finally(() => database.close());
