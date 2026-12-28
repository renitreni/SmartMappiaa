// Create or reset one account per role and set a shared test password (SEED_PASSWORD, required: there is no default).
// Works on SQLite and PostgreSQL (uses the shared database module).
//   SEED_PASSWORD=... SEED_EMAIL_DOMAIN=smartmappia.com node scripts/seed-role-users.js
require('dotenv').config();
const database = require('../lib/database/pool');
const { seedAccount } = require('./lib/seedAccount');
const { requireSeedPassword } = require('./lib/seedPassword');

const sharedPassword = requireSeedPassword('SEED_PASSWORD');
const domain = process.env.SEED_EMAIL_DOMAIN || 'smartmappia.com';
const accounts = [
  { role: 'super admin', local: 'superadmin', profile: { role: 'admin', full_name: 'Super Admin', driver_approved: true, is_super_admin: true } },
  { role: 'admin', local: 'admin', profile: { role: 'admin', full_name: 'Admin User', driver_approved: true } },
  { role: 'passenger', local: 'passenger', profile: { role: 'passenger', full_name: 'Test Passenger' } },
  { role: 'driver', local: 'driver', profile: { role: 'driver', full_name: 'Test Driver', driver_approved: true, driver_verification_status: 'approved', vehicle_type: 'sedan', vehicle_plate: 'TST 1234' } },
  { role: 'merchant (food)', local: 'restaurant', profile: { role: 'merchant', full_name: 'Test Restaurant Owner' }, merchant: { vertical: 'food', name: 'Test Restaurant' } },
  { role: 'merchant (shop)', local: 'shop', profile: { role: 'merchant', full_name: 'Test Shop Owner' }, merchant: { vertical: 'shop', name: 'Test Shop' } },
];

async function ensureMerchant(ownerId, { vertical, name }) {
  const { rowCount } = await database.query('SELECT 1 FROM public.merchants WHERE owner_id = $1', [ownerId]);
  if (rowCount) return;
  await database.query(
    `INSERT INTO public.merchants(owner_id,vertical,name,address,lat,lng,is_active,status)
     VALUES ($1,$2,$3,'Riyadh',24.7136,46.6753,true,'active')`, [ownerId, vertical, name],
  );
}

(async () => {
  const rows = [];
  for (const account of accounts) {
    const email = `${account.local}@${domain}`;
    const password = sharedPassword;
    const { id } = await seedAccount({ email, password, profile: account.profile });
    if (account.merchant) await ensureMerchant(id, account.merchant);
    rows.push({ role: account.role, email, password });
  }
  console.table(rows);
  console.log('Passwords are stored only as scrypt hashes. These are test credentials; change them for real use.');
})().catch((error) => {
  console.error('seed-role-users failed:', error.message || error);
  process.exitCode = 1;
}).finally(() => database.close());
