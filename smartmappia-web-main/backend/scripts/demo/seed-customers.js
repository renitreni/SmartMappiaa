// DEMO-ONLY — create (or reuse) 5 demo customer accounts located in Metro Manila.
//   npm run seed:customers
//
// Each customer is an app_users row + a profiles row (role 'passenger') with
// an address in a different Metro Manila district. Emails follow the pattern
// demo.customerN@smartmappia.com so `npm run seed:clean` can find them.
const { findUserByEmail } = require('./_demo-lib');
const authRepository = require('../../repositories/authRepository');
const profileRepository = require('../../repositories/profileRepository');
const { hashPassword } = require('../../lib/passwords');

// Password comes from DEMO_CUSTOMER_PASSWORD, or is generated per run when unset.
const DEMO_PASSWORD = process.env.DEMO_CUSTOMER_PASSWORD
  || require('node:crypto').randomBytes(9).toString('base64url');

const DEMO_CUSTOMERS = [
  { email: 'demo.customer1@smartmappia.com', full_name: 'Sara Alonzo (Demo)', whatsapp_number: '+639501234567', address: 'Makati, Metro Manila' },
  { email: 'demo.customer2@smartmappia.com', full_name: 'Miguel Herrera (Demo)', whatsapp_number: '+639502345678', address: 'Quezon City, Metro Manila' },
  { email: 'demo.customer3@smartmappia.com', full_name: 'Nora Quizon (Demo)', whatsapp_number: '+639503456789', address: 'Taguig, Metro Manila' },
  { email: 'demo.customer4@smartmappia.com', full_name: 'Karlo Sebastian (Demo)', whatsapp_number: '+639504567890', address: 'Pasig, Metro Manila' },
  { email: 'demo.customer5@smartmappia.com', full_name: 'Rina Dizon (Demo)', whatsapp_number: '+639505678901', address: 'Manila, Metro Manila' },
];

async function run() {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  for (const c of DEMO_CUSTOMERS) {
    let user = await findUserByEmail(c.email);
    if (!user) {
      user = await authRepository.createUser({ email: c.email, passwordHash });
    }
    await profileRepository.upsertProfile({
      id: user.id,
      role: 'passenger',
      full_name: c.full_name,
      whatsapp_number: c.whatsapp_number,
      email: c.email,
      address: c.address,
    });
    console.log(`✓ ${c.full_name.padEnd(24)} ${c.email}  — ${c.address}`);
  }

  console.log(`\n✅ ${DEMO_CUSTOMERS.length} demo customers ready (all located in Metro Manila)`);
  console.log(`   Password for all demo customers: ${DEMO_PASSWORD}\n`);
}

run().catch((e) => { console.error('seed-customers failed:', e.message || e); process.exit(1); });
