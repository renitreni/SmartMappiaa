'use strict';

// Seed one account per role into MySQL / MariaDB using env credentials
// (DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME, DB_PASSWORD).
// SEED_PASSWORD is required: there is no default.
// Idempotent: re-running updates password hashes and profile fields cleanly.
require('dotenv').config();
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const { hashPassword } = require('../lib/passwords');
const { requireSeedPassword } = require('./lib/seedPassword');

const sharedPassword = requireSeedPassword('SEED_PASSWORD');
const domain = process.env.SEED_EMAIL_DOMAIN || 'smartmappia.com';

const accounts = [
  {
    label: 'super admin',
    local: 'superadmin',
    profile: { role: 'admin', full_name: 'Super Admin', driver_approved: 1, driver_verification_status: 'none', is_super_admin: 1 },
  },
  {
    label: 'admin',
    local: 'admin',
    profile: { role: 'admin', full_name: 'Admin User', driver_approved: 1, driver_verification_status: 'none', is_super_admin: 0 },
  },
  {
    label: 'passenger',
    local: 'passenger',
    profile: { role: 'passenger', full_name: 'Test Passenger', driver_approved: 0, driver_verification_status: 'none', is_super_admin: 0 },
  },
  {
    label: 'driver',
    local: 'driver',
    profile: {
      role: 'driver',
      full_name: 'Test Driver',
      driver_approved: 1,
      driver_verification_status: 'approved',
      vehicle_type: 'sedan',
      vehicle_plate: 'TST 1234',
      is_super_admin: 0,
    },
  },
  {
    label: 'merchant (food)',
    local: 'restaurant',
    profile: { role: 'merchant', full_name: 'Test Restaurant Owner', driver_approved: 0, driver_verification_status: 'none', is_super_admin: 0 },
    merchant: { vertical: 'food', name: 'Test Restaurant' },
  },
  {
    label: 'merchant (shop)',
    local: 'shop',
    profile: { role: 'merchant', full_name: 'Test Shop Owner', driver_approved: 0, driver_verification_status: 'none', is_super_admin: 0 },
    merchant: { vertical: 'shop', name: 'Test Shop' },
  },
];

async function ensureSchema(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS app_users (
      id CHAR(36) NOT NULL PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      email_verified_at DATETIME(3) NULL,
      disabled_at DATETIME(3) NULL,
      last_login_at DATETIME(3) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      UNIQUE KEY app_users_email_unique (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await conn.query(`
    CREATE TABLE IF NOT EXISTS profiles (
      id CHAR(36) NOT NULL PRIMARY KEY,
      email VARCHAR(255) NULL,
      full_name VARCHAR(255) NULL,
      role ENUM('passenger','driver','merchant','admin') NOT NULL DEFAULT 'passenger',
      date_of_birth DATE NULL,
      gender VARCHAR(32) NULL,
      national_id VARCHAR(64) NULL,
      mobile_number VARCHAR(32) NULL,
      whatsapp_number VARCHAR(32) NULL,
      vehicle_type VARCHAR(64) NULL,
      vehicle_plate VARCHAR(64) NULL,
      driver_approved TINYINT(1) NOT NULL DEFAULT 0,
      driver_verification_status ENUM('none','submitted','approved','verified','rejected','pending') NOT NULL DEFAULT 'none',
      service_types JSON NOT NULL,
      avatar_url TEXT NULL,
      address TEXT NULL,
      cash_owed DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      cash_owed_limit DECIMAL(14,2) NOT NULL DEFAULT 500.00,
      is_super_admin TINYINT(1) NOT NULL DEFAULT 0,
      disabled_at DATETIME(3) NULL,
      disabled_by CHAR(36) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      CONSTRAINT fk_profiles_user FOREIGN KEY (id) REFERENCES app_users(id) ON DELETE CASCADE,
      CONSTRAINT fk_profiles_disabled_by FOREIGN KEY (disabled_by) REFERENCES profiles(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await conn.query(`
    CREATE TABLE IF NOT EXISTS merchants (
      id CHAR(36) NOT NULL PRIMARY KEY,
      owner_id CHAR(36) NULL,
      vertical ENUM('food','shop') NOT NULL DEFAULT 'food',
      name VARCHAR(255) NOT NULL,
      cuisine_type VARCHAR(128) NULL,
      description TEXT NULL,
      logo_url TEXT NULL,
      address TEXT NULL,
      street VARCHAR(255) NULL,
      building_number VARCHAR(64) NULL,
      lat DOUBLE NULL,
      lng DOUBLE NULL,
      service_radius_km DECIMAL(10,2) NOT NULL DEFAULT 15.00,
      is_active TINYINT(1) NOT NULL DEFAULT 0,
      status ENUM('active','suspended','pending','rejected') NOT NULL DEFAULT 'active',
      accepting_orders TINYINT(1) NOT NULL DEFAULT 1,
      credit_limit DECIMAL(14,2) NOT NULL DEFAULT 500.00,
      credit_used DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      is_featured TINYINT(1) NOT NULL DEFAULT 0,
      badge VARCHAR(64) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE KEY merchants_owner_unique (owner_id),
      CONSTRAINT fk_merchants_owner FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function run() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = Number(process.env.DB_PORT || 3306);
  const database = process.env.DB_DATABASE;
  const user = process.env.DB_USERNAME;
  const password = process.env.DB_PASSWORD;

  if (!database || !user || !password) {
    throw new Error('DB_DATABASE, DB_USERNAME, and DB_PASSWORD must be set in environment');
  }

  const conn = await mysql.createConnection({ host, port, database, user, password });
  try {
    await ensureSchema(conn);
    const results = [];

    for (const account of accounts) {
      const email = `${account.local}@${domain}`.toLowerCase();
      const passwordHash = await hashPassword(sharedPassword);

      const [existing] = await conn.execute(
        'SELECT id FROM app_users WHERE LOWER(email) = ? LIMIT 1',
        [email],
      );

      let userId;
      let status;
      if (existing.length > 0) {
        userId = existing[0].id;
        await conn.execute(
          'UPDATE app_users SET password_hash = ?, disabled_at = NULL WHERE id = ?',
          [passwordHash, userId],
        );
        status = 'updated';
      } else {
        userId = crypto.randomUUID();
        await conn.execute(
          'INSERT INTO app_users (id, email, password_hash) VALUES (?, ?, ?)',
          [userId, email, passwordHash],
        );
        status = 'created';
      }

      const p = account.profile;
      await conn.execute(
        `INSERT INTO profiles (
           id, email, full_name, role, vehicle_type, vehicle_plate,
           driver_approved, driver_verification_status, service_types, is_super_admin, disabled_at, disabled_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)
         ON DUPLICATE KEY UPDATE
           email = VALUES(email),
           full_name = VALUES(full_name),
           role = VALUES(role),
           vehicle_type = VALUES(vehicle_type),
           vehicle_plate = VALUES(vehicle_plate),
           driver_approved = VALUES(driver_approved),
           driver_verification_status = VALUES(driver_verification_status),
           is_super_admin = VALUES(is_super_admin),
           disabled_at = NULL,
           disabled_by = NULL`,
        [
          userId,
          email,
          p.full_name,
          p.role,
          p.vehicle_type || null,
          p.vehicle_plate || null,
          p.driver_approved ? 1 : 0,
          p.driver_verification_status || 'none',
          JSON.stringify(['pick_drop', 'food', 'shop']),
          p.is_super_admin ? 1 : 0,
        ],
      );

      if (account.merchant) {
        const [existingMerchant] = await conn.execute(
          'SELECT id FROM merchants WHERE owner_id = ? LIMIT 1',
          [userId],
        );
        if (existingMerchant.length === 0) {
          await conn.execute(
            `INSERT INTO merchants (id, owner_id, vertical, name, address, lat, lng, is_active, status)
             VALUES (?, ?, ?, ?, 'Riyadh', 24.7136, 46.6753, 1, 'active')`,
            [crypto.randomUUID(), userId, account.merchant.vertical, account.merchant.name],
          );
        }
      }

      results.push({
        role: account.label,
        db_role: p.role,
        is_super_admin: Boolean(p.is_super_admin),
        email,
        password: sharedPassword,
        status,
      });
    }

    console.table(results);
    console.log('MySQL seeding complete (passwords stored as scrypt hashes).');
  } finally {
    await conn.end();
  }
}

run().catch((err) => {
  console.error('seed-mysql-accounts failed:', err.message || err);
  process.exitCode = 1;
});
