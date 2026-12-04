-- SQLite baseline generated from migrations/postgres (0001, 0002, 0004, 0005, 0007).
-- Functions from 0003 live in lib/database/functions.js. Do not edit applied migrations.
-- Plain PostgreSQL baseline reconstructed from the application schema. Review README.md before production use.
-- PostgreSQL 15+. Deliberately fail on existing application tables.

create table app_users (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  email text not null,
  password_hash text not null,
  email_verified_at text_ts,
  disabled_at text_ts,
  last_login_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create unique index app_users_email_lower_unique on app_users(lower(email));

create table profiles (
  id text primary key references app_users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'passenger' check (role in ('passenger','driver','merchant','admin')),
  date_of_birth date,
  gender text,
  national_id text,
  mobile_number text,
  whatsapp_number text,
  vehicle_type text,
  vehicle_plate text,
  driver_approved integer_bool not null default 0,
  driver_verification_status text not null default 'none',
  service_types text_arr not null default '["pick_drop","food","shop"]' check (json_valid(service_types) and json_array_length(service_types)>0),
  avatar_url text,
  address text,
  cash_owed numeric(14,2) not null default 0 check(cash_owed>=0),
  cash_owed_limit numeric(14,2) not null default 500 check(cash_owed_limit>0),
  is_super_admin integer_bool not null default 0,
  disabled_at text_ts,
  disabled_by text references profiles(id) on delete set null,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  check(driver_verification_status in ('none','submitted','approved','verified','rejected','pending'))
);

create table merchants (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  owner_id text references profiles(id) on delete set null,
  vertical text not null default 'food' check(vertical in ('food','shop')),
  name text not null,
  cuisine_type text,
  description text,
  logo_url text,
  address text,
  street text,
  building_number text,
  lat real check(lat between -90 and 90),
  lng real check(lng between -180 and 180),
  service_radius_km numeric(10,2) not null default 15 check(service_radius_km>0),
  is_active integer_bool not null default 0,
  status text not null default 'active' check(status in ('active','suspended','pending','rejected')),
  accepting_orders integer_bool not null default 1,
  credit_limit numeric(14,2) not null default 500 check(credit_limit>=0),
  credit_used numeric(14,2) not null default 0 check(credit_used>=0),
  is_featured integer_bool not null default 0,
  badge text,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique(owner_id)
);

create table merchant_hours (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  merchant_id text not null references merchants(id) on delete cascade,
  weekday integer not null check(weekday between 0 and 6),
  opens_at time not null,
  closes_at time not null,
  check(opens_at<>closes_at),
  unique(merchant_id,weekday,opens_at)
);

create table bookings (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  booking_code text not null unique default ('SM-' || upper(hex(randomblob(16)))),
  user_id text references profiles(id) on delete set null,
  assigned_driver_id text references profiles(id) on delete set null,
  order_type text not null default 'pick_drop' check(order_type in ('pick_drop','food','shop')),
  trip_type text not null,
  airport_terminal text,
  pickup_address text not null,
  pickup_street text,
  pickup_building text,
  pickup_lat real check(pickup_lat between -90 and 90),
  pickup_lng real check(pickup_lng between -180 and 180),
  dropoff_address text not null,
  dropoff_street text,
  dropoff_building text,
  dropoff_lat real check(dropoff_lat between -90 and 90),
  dropoff_lng real check(dropoff_lng between -180 and 180),
  pickup_datetime text_ts not null,
  passenger_count integer not null default 1 check(passenger_count>0),
  luggage_count integer not null default 0 check(luggage_count>=0),
  notes text,
  passenger_name text,
  passenger_mobile text,
  passenger_whatsapp text,
  passenger_email text,
  fare_amount numeric(14,2) not null check(fare_amount>=0),
  distance_km numeric(12,2) check(distance_km>=0),
  distance_surcharge numeric(14,2) not null default 0 check(distance_surcharge>=0),
  vat_amount numeric(14,2) not null default 0 check(vat_amount>=0),
  vat_rate numeric(8,6) not null default 0.15 check(vat_rate between 0 and 1),
  total_amount numeric(14,2) check(total_amount>=0),
  currency text not null default 'SAR',
  payment_method text not null default 'stcpay' check(payment_method in ('stcpay','stcpay_manual','cash','tap')),
  payment_status text not null default 'awaiting_proof',
  booking_status text not null default 'pending_payment',
  driver_ride_status text,
  verification_mode text,
  gateway_charge_id text,
  confirmed_at text_ts,
  test_auto_verified_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  check(booking_status in
  ('pending_payment','payment_under_review','confirmed','driver_assigned','driver_on_the_way','arrived','in_progress','completed','cancelled')),
  check(driver_ride_status in ('accepted','on_the_way','arrived','started','completed','cancelled')),
  check(payment_status in ('awaiting_proof','proof_uploaded','verified','rejected','pending','failed','refunded')),
  check(verification_mode in ('test_auto','admin_manual','gateway_webhook'))
);

create table menu_categories (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  merchant_id text not null references merchants(id) on delete cascade,
  name text not null,
  description text,
  image_url text,
  sort_order integer not null default 0,
  is_active integer_bool not null default 1,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table menu_items (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  merchant_id text not null references merchants(id) on delete restrict,
  category_id text references menu_categories(id) on delete set null,
  name text not null,
  description text,
  image_url text,
  price numeric(14,2) not null check(price>0),
  net_price numeric(14,2) check(net_price>0 and net_price<=price),
  is_available integer_bool not null default 1,
  item_type text not null default 'meal_package' check(item_type in ('meal_package','drink_dessert_addon')),
  size_options text_json check(size_options is null or (json_valid(size_options) and json_type(size_options)='array')),
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table product_categories (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  merchant_id text not null references merchants(id) on delete cascade,
  name text not null,
  description text,
  image_url text,
  sort_order integer not null default 0,
  is_active integer_bool not null default 1,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table products (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  merchant_id text not null references merchants(id) on delete restrict,
  category_id text references product_categories(id) on delete set null,
  name text not null,
  description text,
  image_url text,
  price numeric(14,2) not null check(price>0),
  net_price numeric(14,2) check(net_price>0 and net_price<=price),
  is_available integer_bool not null default 1,
  brand text,
  unit text,
  weight_grams integer check(weight_grams>=0),
  barcode text,
  stock_quantity integer not null default 0 check(stock_quantity>=0),
  low_stock_threshold integer not null default 5 check(low_stock_threshold>=0),
  track_stock integer_bool not null default 1,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table product_variants (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  product_id text not null references products(id) on delete cascade,
  sku text,
  label text not null,
  price numeric(14,2) check(price>0),
  net_price numeric(14,2) check(net_price>0 and (price is null or net_price<=price)),
  stock_quantity integer not null default 0 check(stock_quantity>=0),
  sort_order integer not null default 0,
  is_available integer_bool not null default 1,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique(product_id,sku)
);

create table carts (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  customer_id text not null references profiles(id) on delete cascade,
  merchant_id text not null references merchants(id) on delete cascade,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique(customer_id,merchant_id)
);

create table cart_items (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  cart_id text not null references carts(id) on delete cascade,
  menu_item_id text not null references menu_items(id) on delete cascade,
  size text,
  quantity integer not null check(quantity between 1 and 10000),
  unit_price numeric(14,2) not null check(unit_price>0),
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table orders (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  order_code text not null unique default ('FD-' || upper(hex(randomblob(16)))),
  customer_id text references profiles(id) on delete set null,
  merchant_id text not null references merchants(id) on delete restrict,
  status text not null default 'pending',
  subtotal numeric(14,2) not null check(subtotal>=0),
  delivery_fee numeric(14,2) not null default 0 check(delivery_fee>=0),
  delivery_surcharge numeric(14,2) not null default 0 check(delivery_surcharge>=0),
  driver_fee numeric(14,2) not null default 0 check(driver_fee>=0),
  driver_fee_rate numeric(8,6) not null default 0.9 check(driver_fee_rate between 0 and 1),
  platform_margin_total numeric(14,2) not null default 0 check(platform_margin_total>=0 and platform_margin_total<=subtotal),
  vat_amount numeric(14,2) not null default 0 check(vat_amount>=0),
  vat_rate numeric(8,6) not null default 0.15 check(vat_rate between 0 and 1),
  total numeric(14,2) not null check(total>=0),
  distance_km numeric(12,2) check(distance_km>=0),
  delivery_address text not null,
  delivery_lat real check(delivery_lat between -90 and 90),
  delivery_lng real check(delivery_lng between -180 and 180),
  delivery_street text,
  delivery_building text,
  contact_phone text,
  payment_status text not null default 'awaiting',
  payment_method text not null default 'stcpay',
  gateway_charge_id text,
  gateway_transaction_id text,
  accepted_at text_ts,
  ready_at text_ts,
  delivered_at text_ts,
  reject_reason text,
  cancelled_by text,
  cancelled_at text_ts,
  preparing_reminder_count integer not null default 0 check(preparing_reminder_count>=0),
  preparing_reminder_last_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  check(status in ('pending','accepted','preparing','ready','out_for_delivery','delivered','rejected','cancelled')),
  check(payment_status in ('awaiting','paid','failed','refunded')),
  check(payment_method in ('stcpay','cash','tap')),
  check(cancelled_by in ('customer','merchant','admin','system','driver')),
  check(total=subtotal+delivery_fee+vat_amount),
  check(driver_fee<=delivery_fee and delivery_surcharge<=delivery_fee)
);

create table order_items (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  order_id text not null references orders(id) on delete cascade,
  menu_item_id text references menu_items(id) on delete set null,
  size_snapshot text,
  name_snapshot text not null,
  unit_price numeric(14,2) not null check(unit_price>0),
  quantity integer not null check(quantity>0),
  line_total numeric(14,2) not null check(line_total=unit_price*quantity),
  margin_per_item numeric(14,2) not null default 0 check(margin_per_item>=0 and margin_per_item<=unit_price),
  margin_total numeric(14,2) not null default 0 check(margin_total=margin_per_item*quantity),
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table order_payments (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  order_id text not null references orders(id) on delete restrict,
  provider text not null,
  amount numeric(14,2) not null check(amount>=0),
  status text not null default 'awaiting',
  proof_path text,
  file_name text,
  mime_type text,
  size_bytes integer check(size_bytes>=0),
  gateway_transaction_id text unique,
  gateway_raw text_json,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table deliveries (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  order_id text not null unique references orders(id) on delete restrict,
  driver_id text references profiles(id) on delete set null,
  status text not null default 'searching' check(status in ('searching','open','assigned','picked_up','delivered','cancelled')),
  fee numeric(14,2) not null default 0 check(fee>=0),
  pickup_photo_path text,
  delivery_photo_path text,
  picked_up_at text_ts,
  delivered_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table ratings (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  order_id text unique references orders(id) on delete set null,
  customer_id text references profiles(id) on delete set null,
  merchant_id text references merchants(id) on delete set null,
  food_rating integer not null check(food_rating between 1 and 5),
  comment text,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table shop_carts (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  customer_id text not null references profiles(id) on delete cascade,
  merchant_id text not null references merchants(id) on delete cascade,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique(customer_id,merchant_id)
);

create table shop_cart_items (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  cart_id text not null references shop_carts(id) on delete cascade,
  product_id text not null references products(id) on delete cascade,
  variant_id text references product_variants(id) on delete cascade,
  quantity integer not null check(quantity between 1 and 10000),
  unit_price numeric(14,2) not null check(unit_price>0),
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table shop_orders (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  order_code text not null unique default ('SH-' || upper(hex(randomblob(16)))),
  customer_id text references profiles(id) on delete set null,
  merchant_id text not null references merchants(id) on delete restrict,
  status text not null default 'pending',
  subtotal numeric(14,2) not null check(subtotal>=0),
  delivery_fee numeric(14,2) not null default 0 check(delivery_fee>=0),
  delivery_surcharge numeric(14,2) not null default 0 check(delivery_surcharge>=0),
  driver_fee numeric(14,2) not null default 0 check(driver_fee>=0),
  driver_fee_rate numeric(8,6) not null default 0.9 check(driver_fee_rate between 0 and 1),
  platform_margin_total numeric(14,2) not null default 0 check(platform_margin_total>=0 and platform_margin_total<=subtotal),
  vat_amount numeric(14,2) not null default 0 check(vat_amount>=0),
  vat_rate numeric(8,6) not null default 0.15 check(vat_rate between 0 and 1),
  total numeric(14,2) not null check(total>=0),
  distance_km numeric(12,2) check(distance_km>=0),
  delivery_address text not null,
  delivery_lat real check(delivery_lat between -90 and 90),
  delivery_lng real check(delivery_lng between -180 and 180),
  delivery_street text,
  delivery_building text,
  contact_phone text,
  payment_status text not null default 'awaiting',
  payment_method text not null default 'stcpay',
  gateway_charge_id text,
  gateway_transaction_id text,
  accepted_at text_ts,
  ready_at text_ts,
  delivered_at text_ts,
  reject_reason text,
  cancelled_by text,
  cancelled_at text_ts,
  packed_at text_ts,
  stock_reserved_at text_ts,
  stock_released_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  check(status in ('pending','accepted','packing','ready','out_for_delivery','delivered','rejected','cancelled')),
  check(payment_status in ('awaiting','paid','failed','refunded')),
  check(payment_method in ('stcpay','cash','tap')),
  check(cancelled_by in ('customer','merchant','admin','system','driver')),
  check(total=subtotal+delivery_fee+vat_amount),
  check(driver_fee<=delivery_fee and delivery_surcharge<=delivery_fee)
);

create table shop_order_items (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  order_id text not null references shop_orders(id) on delete cascade,
  product_id text references products(id) on delete restrict,
  variant_id text references product_variants(id) on delete restrict,
  variant_label_snapshot text,
  sku_snapshot text,
  reserved_qty integer not null default 0 check(reserved_qty>=0 and reserved_qty<=quantity),
  name_snapshot text not null,
  unit_price numeric(14,2) not null check(unit_price>0),
  quantity integer not null check(quantity>0),
  line_total numeric(14,2) not null check(line_total=unit_price*quantity),
  margin_per_item numeric(14,2) not null default 0 check(margin_per_item>=0 and margin_per_item<=unit_price),
  margin_total numeric(14,2) not null default 0 check(margin_total=margin_per_item*quantity),
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table shop_order_payments (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  order_id text not null references shop_orders(id) on delete restrict,
  provider text not null,
  amount numeric(14,2) not null check(amount>=0),
  status text not null default 'awaiting',
  proof_path text,
  file_name text,
  mime_type text,
  size_bytes integer check(size_bytes>=0),
  gateway_transaction_id text unique,
  gateway_raw text_json,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table shop_deliveries (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  order_id text not null unique references shop_orders(id) on delete restrict,
  driver_id text references profiles(id) on delete set null,
  status text not null default 'searching' check(status in ('searching','open','assigned','picked_up','delivered','cancelled')),
  fee numeric(14,2) not null default 0 check(fee>=0),
  pickup_photo_path text,
  delivery_photo_path text,
  picked_up_at text_ts,
  delivered_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table shop_ratings (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  order_id text unique references shop_orders(id) on delete set null,
  customer_id text references profiles(id) on delete set null,
  merchant_id text references merchants(id) on delete set null,
  product_rating integer not null check(product_rating between 1 and 5),
  comment text,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table payment_proofs (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  booking_id text not null references bookings(id) on delete restrict,
  file_url text not null,
  file_name text,
  file_mime_type text,
  file_size_bytes integer check(file_size_bytes>=0),
  file_hash text,
  status text not null default 'uploaded',
  verification_mode text,
  admin_reviewer_id text references profiles(id) on delete set null,
  reviewed_at text_ts,
  rejection_reason text,
  test_auto_verified_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table payments (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  booking_id text not null references bookings(id) on delete restrict,
  provider text not null,
  amount numeric(14,2) not null check(amount>=0),
  currency text not null default 'SAR',
  status text not null,
  manual_reference text,
  verified_by_admin_id text references profiles(id) on delete set null,
  verified_by_system integer_bool not null default 0,
  verification_mode text,
  verified_at text_ts,
  gateway_provider text,
  gateway_payment_id text unique,
  gateway_reference text,
  gateway_status text,
  gateway_raw text_json,
  notes text,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table tracking_events (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  booking_id text not null references bookings(id) on delete cascade,
  event_type text not null,
  title text,
  message text,
  created_by_user_id text references profiles(id) on delete set null,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table ledger_entries (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  booking_id text not null unique references bookings(id) on delete restrict,
  driver_id text references profiles(id) on delete set null,
  gross_fare numeric(14,2) not null,
  platform_commission numeric(14,2) not null,
  manual_payment_fee numeric(14,2) not null,
  driver_gross numeric(14,2) not null,
  driver_net numeric(14,2) not null,
  platform_net numeric(14,2) not null,
  payout_status text not null default 'pending',
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table driver_cash_ledger (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  driver_id text references profiles(id) on delete set null,
  booking_id text references bookings(id) on delete restrict,
  type text not null check(type in ('charge','settlement')),
  amount numeric(14,2) not null check(amount>0),
  balance_after numeric(14,2) not null check(balance_after>=0),
  note text,
  created_by text references profiles(id) on delete set null,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table driver_documents (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  driver_id text not null references profiles(id) on delete cascade,
  doc_type text not null,
  storage_path text not null,
  file_name text,
  mime_type text,
  file_size_bytes integer check(file_size_bytes>=0),
  file_hash text,
  expiry_date date,
  status text not null default 'pending',
  rejection_reason text,
  reviewed_at text_ts,
  reviewed_by_admin_id text references profiles(id) on delete set null,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique(driver_id,doc_type),
  check(status in ('pending','verified','rejected','expired'))
);

create table driver_locations (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  driver_id text not null references profiles(id) on delete cascade,
  lat real not null check(lat between -90 and 90),
  lng real not null check(lng between -180 and 180),
  accuracy_meters real check(accuracy_meters>=0),
  heading real check(heading>=0 and heading<360),
  speed_kmh real check(speed_kmh>=0),
  recorded_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table dispatch_offers (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  driver_id text not null references profiles(id) on delete cascade,
  booking_id text references bookings(id) on delete cascade,
  order_id text references orders(id) on delete cascade,
  shop_order_id text references shop_orders(id) on delete cascade,
  round integer not null default 1 check(round>0),
  distance_km numeric(12,2) check(distance_km>=0),
  status text not null default 'pending' check(status in ('pending','accepted','declined','expired','cancelled')),
  expires_at text_ts not null,
  responded_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  check(num_nonnulls(booking_id,order_id,shop_order_id)=1)
);

create table driver_ratings (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  driver_id text references profiles(id) on delete set null,
  customer_id text references profiles(id) on delete set null,
  booking_id text references bookings(id) on delete cascade,
  order_id text references orders(id) on delete cascade,
  shop_order_id text references shop_orders(id) on delete cascade,
  stars integer not null check(stars between 1 and 5),
  comment text,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  check(num_nonnulls(booking_id,order_id,shop_order_id)=1),
  unique(booking_id),
  unique(order_id),
  unique(shop_order_id)
);

create table merchant_credit_ledger (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  merchant_id text not null references merchants(id) on delete restrict,
  order_id text references orders(id) on delete restrict,
  shop_order_id text references shop_orders(id) on delete restrict,
  type text not null,
  amount numeric(14,2) not null,
  balance_after numeric(14,2) not null check(balance_after>=0),
  note text,
  created_by text references profiles(id) on delete set null,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table device_push_tokens (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  user_id text not null references profiles(id) on delete cascade,
  token text not null unique,
  platform text not null check(platform in ('android','ios','web')),
  app_version text,
  last_seen_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table notification_events (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  user_id text not null references profiles(id) on delete cascade,
  booking_id text references bookings(id) on delete cascade,
  order_id text references orders(id) on delete cascade,
  shop_order_id text references shop_orders(id) on delete cascade,
  type text not null,
  channel text not null default 'in_app',
  code text,
  read_at text_ts,
  sent_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table fd_analytics_events (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  event_name text not null,
  user_id text references profiles(id) on delete set null,
  merchant_id text references merchants(id) on delete set null,
  order_id text references orders(id) on delete set null,
  shop_order_id text references shop_orders(id) on delete set null,
  params text_json,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table audit_logs (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  actor_id text references profiles(id) on delete set null,
  action text not null,
  resource_type text,
  resource_id text,
  meta text_json,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table app_settings (
  key text primary key,
  value text_json,
  updated_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_by text references profiles(id) on delete set null
);

create table admin_login_events (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  profile_id text references profiles(id) on delete set null,
  email text,
  role text,
  ip text,
  user_agent text,
  occurred_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table error_logs (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  occurred_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  severity text not null default 'error',
  label text not null,
  message text not null,
  error_name text,
  stack text,
  request_id text,
  method text,
  path text,
  status_code integer,
  ip text,
  user_agent text,
  user_id text references profiles(id) on delete set null,
  user_email text,
  user_role text,
  fingerprint text,
  suppressed_count integer not null default 0 check(suppressed_count>=0),
  resolved_at text_ts,
  resolved_by text references profiles(id) on delete set null
);

create table payment_customers (
  user_id text primary key references profiles(id) on delete cascade,
  provider text not null default 'tap',
  gateway_customer_id text not null,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique(provider,gateway_customer_id)
);

create table saved_payment_methods (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  user_id text not null references profiles(id) on delete cascade,
  provider text not null default 'tap',
  gateway_customer_id text not null,
  gateway_card_id text not null,
  payment_agreement_id text,
  brand text,
  last4 text check(length(last4)=4 and last4 not glob '*[^0-9]*'),
  exp_month integer check(exp_month between 1 and 12),
  exp_year integer,
  funding text,
  is_default integer_bool not null default 0,
  consent_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  consent_reference text,
  last_used_at text_ts,
  deleted_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  check(not is_default or deleted_at is null)
);

create table webhook_events (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  provider text not null,
  event_type text,
  gateway_payment_id text,
  signature_verified integer_bool not null default 0,
  verified_by_fetch integer_bool not null default 0,
  payload text_json,
  payload_sha256 text,
  booking_id text references bookings(id) on delete set null,
  order_id text references orders(id) on delete set null,
  shop_order_id text references shop_orders(id) on delete set null,
  processed_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

insert into app_settings(key,value) values ('max_distance_km','null'),('stcpay_enabled','true');

-- Plain PostgreSQL indexes and database privilege helper.
create unique index cart_item_identity on cart_items(cart_id,menu_item_id,coalesce(size,''));
create unique index shop_cart_item_identity on shop_cart_items(cart_id,product_id,coalesce(variant_id,'00000000-0000-0000-0000-000000000000'));
create unique index uq_spm_one_default on saved_payment_methods(user_id) where is_default and deleted_at is null;
create unique index uq_spm_active_card on saved_payment_methods(user_id,provider,gateway_card_id) where deleted_at is null;
create unique index driver_cash_booking_charge on driver_cash_ledger(booking_id) where type='charge' and booking_id is not null;
create index driver_latest_fix on driver_locations(driver_id,recorded_at desc);
create index error_logs_unresolved on error_logs(occurred_at desc) where resolved_at is null;
create index error_logs_fingerprint on error_logs(fingerprint,occurred_at desc);
create index login_events_time on admin_login_events(occurred_at desc);
create index offers_expiry on dispatch_offers(expires_at) where status='pending';
create unique index dispatch_one_pending_booking_id on dispatch_offers(booking_id) where status='pending' and booking_id is not null;
create unique index dispatch_one_pending_order_id on dispatch_offers(order_id) where status='pending' and order_id is not null;
create unique index dispatch_one_pending_shop_order_id on dispatch_offers(shop_order_id) where status='pending' and shop_order_id is not null;
create unique index order_cash_once on order_payments(order_id) where provider='cash' and status='paid';
create unique index shop_order_cash_once on shop_order_payments(order_id) where provider='cash' and status='paid';
create index profiles_disabled_by_idx on profiles(disabled_by);
create index merchants_owner_id_idx on merchants(owner_id);
create index merchant_hours_merchant_id_idx on merchant_hours(merchant_id);
create index bookings_user_id_idx on bookings(user_id);
create index bookings_assigned_driver_id_idx on bookings(assigned_driver_id);
create index menu_categories_merchant_id_idx on menu_categories(merchant_id);
create index menu_items_merchant_id_idx on menu_items(merchant_id);
create index menu_items_category_id_idx on menu_items(category_id);
create index product_categories_merchant_id_idx on product_categories(merchant_id);
create index products_merchant_id_idx on products(merchant_id);
create index products_category_id_idx on products(category_id);
create index product_variants_product_id_idx on product_variants(product_id);
create index carts_customer_id_idx on carts(customer_id);
create index carts_merchant_id_idx on carts(merchant_id);
create index cart_items_cart_id_idx on cart_items(cart_id);
create index cart_items_menu_item_id_idx on cart_items(menu_item_id);
create index orders_customer_id_idx on orders(customer_id);
create index orders_merchant_id_idx on orders(merchant_id);
create index order_items_order_id_idx on order_items(order_id);
create index order_items_menu_item_id_idx on order_items(menu_item_id);
create index order_payments_order_id_idx on order_payments(order_id);
create index deliveries_order_id_idx on deliveries(order_id);
create index deliveries_driver_id_idx on deliveries(driver_id);
create index ratings_order_id_idx on ratings(order_id);
create index ratings_customer_id_idx on ratings(customer_id);
create index ratings_merchant_id_idx on ratings(merchant_id);
create index shop_carts_customer_id_idx on shop_carts(customer_id);
create index shop_carts_merchant_id_idx on shop_carts(merchant_id);
create index shop_cart_items_cart_id_idx on shop_cart_items(cart_id);
create index shop_cart_items_product_id_idx on shop_cart_items(product_id);
create index shop_cart_items_variant_id_idx on shop_cart_items(variant_id);
create index shop_orders_customer_id_idx on shop_orders(customer_id);
create index shop_orders_merchant_id_idx on shop_orders(merchant_id);
create index shop_order_items_order_id_idx on shop_order_items(order_id);
create index shop_order_items_product_id_idx on shop_order_items(product_id);
create index shop_order_items_variant_id_idx on shop_order_items(variant_id);
create index shop_order_payments_order_id_idx on shop_order_payments(order_id);
create index shop_deliveries_order_id_idx on shop_deliveries(order_id);
create index shop_deliveries_driver_id_idx on shop_deliveries(driver_id);
create index shop_ratings_order_id_idx on shop_ratings(order_id);
create index shop_ratings_customer_id_idx on shop_ratings(customer_id);
create index shop_ratings_merchant_id_idx on shop_ratings(merchant_id);
create index payment_proofs_booking_id_idx on payment_proofs(booking_id);
create index payment_proofs_admin_reviewer_id_idx on payment_proofs(admin_reviewer_id);
create index payments_booking_id_idx on payments(booking_id);
create index payments_verified_by_admin_id_idx on payments(verified_by_admin_id);
create index tracking_events_booking_id_idx on tracking_events(booking_id);
create index tracking_events_created_by_user_id_idx on tracking_events(created_by_user_id);
create index ledger_entries_booking_id_idx on ledger_entries(booking_id);
create index ledger_entries_driver_id_idx on ledger_entries(driver_id);
create index driver_cash_ledger_driver_id_idx on driver_cash_ledger(driver_id);
create index driver_cash_ledger_booking_id_idx on driver_cash_ledger(booking_id);
create index driver_cash_ledger_created_by_idx on driver_cash_ledger(created_by);
create index driver_documents_driver_id_idx on driver_documents(driver_id);
create index driver_documents_reviewed_by_admin_id_idx on driver_documents(reviewed_by_admin_id);
create index driver_locations_driver_id_idx on driver_locations(driver_id);
create index dispatch_offers_driver_id_idx on dispatch_offers(driver_id);
create index dispatch_offers_booking_id_idx on dispatch_offers(booking_id);
create index dispatch_offers_order_id_idx on dispatch_offers(order_id);
create index dispatch_offers_shop_order_id_idx on dispatch_offers(shop_order_id);
create index driver_ratings_driver_id_idx on driver_ratings(driver_id);
create index driver_ratings_customer_id_idx on driver_ratings(customer_id);
create index driver_ratings_booking_id_idx on driver_ratings(booking_id);
create index driver_ratings_order_id_idx on driver_ratings(order_id);
create index driver_ratings_shop_order_id_idx on driver_ratings(shop_order_id);
create index merchant_credit_ledger_merchant_id_idx on merchant_credit_ledger(merchant_id);
create index merchant_credit_ledger_order_id_idx on merchant_credit_ledger(order_id);
create index merchant_credit_ledger_shop_order_id_idx on merchant_credit_ledger(shop_order_id);
create index merchant_credit_ledger_created_by_idx on merchant_credit_ledger(created_by);
create index device_push_tokens_user_id_idx on device_push_tokens(user_id);
create index notification_events_user_id_idx on notification_events(user_id);
create index notification_events_booking_id_idx on notification_events(booking_id);
create index notification_events_order_id_idx on notification_events(order_id);
create index notification_events_shop_order_id_idx on notification_events(shop_order_id);
create index fd_analytics_events_user_id_idx on fd_analytics_events(user_id);
create index fd_analytics_events_merchant_id_idx on fd_analytics_events(merchant_id);
create index fd_analytics_events_order_id_idx on fd_analytics_events(order_id);
create index fd_analytics_events_shop_order_id_idx on fd_analytics_events(shop_order_id);
create index audit_logs_actor_id_idx on audit_logs(actor_id);
create index app_settings_updated_by_idx on app_settings(updated_by);
create index admin_login_events_profile_id_idx on admin_login_events(profile_id);
create index error_logs_user_id_idx on error_logs(user_id);
create index error_logs_resolved_by_idx on error_logs(resolved_by);
create index payment_customers_user_id_idx on payment_customers(user_id);
create index saved_payment_methods_user_id_idx on saved_payment_methods(user_id);
create index webhook_events_booking_id_idx on webhook_events(booking_id);
create index webhook_events_order_id_idx on webhook_events(order_id);
create index webhook_events_shop_order_id_idx on webhook_events(shop_order_id);

-- RPC privilege introspection is service-only; avoid dynamic SQL injection.

-- App-managed bearer sessions and single-use password recovery state.
create table app_sessions (
  id text primary key default (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),
  token_hash text not null unique,
  user_id text not null references app_users(id) on delete cascade,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  idle_expires_at text_ts not null,
  absolute_expires_at text_ts not null,
  revoked_at text_ts,
  user_agent text,
  ip text
);
create index app_sessions_user_idx on app_sessions(user_id);
create index app_sessions_expiry_idx on app_sessions(idle_expires_at,absolute_expires_at);

create table password_reset_flows (
  state_hash text primary key,
  user_id text not null references app_users(id) on delete cascade,
  expires_at text_ts not null,
  consumed_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index password_reset_flows_expiry_idx on password_reset_flows(expires_at);

create table password_reset_tokens (
  token_hash text primary key,
  user_id text not null references app_users(id) on delete cascade,
  expires_at text_ts not null,
  consumed_at text_ts,
  created_at text_ts not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index password_reset_tokens_expiry_idx on password_reset_tokens(expires_at);
