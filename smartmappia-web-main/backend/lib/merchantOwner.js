// ---------------------------------------------------------------------
// Shared guard for admin-provisioned merchant owner accounts.
//
// Restaurants (food) and stores (shop) are both onboarded the same way: an
// admin creates the owner's auth account, sets its password and grants it the
// merchant role. Both verticals must refuse the same thing — pointing that
// flow at a Smart Mappia STAFF account.
//
// Without this guard, "Assign owner" on an email belonging to an admin would
// upsert role:'merchant' over their profile (demoting them) AND overwrite
// their password: a complete takeover of a colleague's admin account, driven
// from inside the admin portal. Mirrors the signup-side refusal in
// authController (handbook §13.3.4) — admin accounts are provisioned ONLY by
// the seed scripts and the ADMIN_EMAILS allow-list.
// ---------------------------------------------------------------------
const { config } = require('./config');
const owners = require('../repositories/merchantOwnerRepository');
const { hashPassword } = require('./passwords');
const { emailError, passwordError } = require('./validate');

const STAFF_EMAIL_MESSAGE =
  'This email belongs to a Smart Mappia staff account and cannot be linked as a merchant owner.';

async function provisionOwner(vertical, businessId, body) {
  const email = String(body.email || '').trim().toLowerCase();
  const validation = emailError(email) || passwordError(body.password);
  if (validation) return { status: 400, error: validation };
  if (config.adminEmails.includes(email)) return { status: 403, error: STAFF_EMAIL_MESSAGE };

  return owners.withOwnerLink(vertical, businessId, email, async (profile) => {
    if (profile?.role === 'admin' || profile?.is_super_admin) {
      return { status: 403, error: STAFF_EMAIL_MESSAGE };
    }
    // Bind confirmation to the account found under this email, and check
    // again under lock on resubmission before changing any credentials.
    if (profile && body.confirm_owner_id !== profile.id) {
      return {
        status: 409,
        failure_reason: 'owner_confirmation_required',
        error: 'Confirm reuse of the existing account before resetting its password.',
        details: { ownerId: profile.id },
      };
    }
    if (!profile && body.confirm_owner_id) {
      return { status: 409, error: 'The account changed. Check the email and try again.' };
    }
    return {
      passwordHash: await hashPassword(body.password),
      full_name: body.full_name || null,
      phone: body.phone || null,
    };
  });
}

module.exports = { provisionOwner, STAFF_EMAIL_MESSAGE };
