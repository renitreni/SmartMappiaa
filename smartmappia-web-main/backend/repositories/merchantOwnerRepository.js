'use strict';

const database = require('../lib/database/pool');
const auth = require('./authRepository');
const profiles = require('./profileRepository');

// Keep the business creation separate. Roll back ALL owner changes if the
// profile or final link cannot be saved, including an existing password reset.
async function withOwnerLink(vertical, businessId, email, decide) {
  return database.transaction(async (client) => {
    const business = await client.query(
      'SELECT owner_id FROM public.merchants WHERE id=$1 AND vertical=$2 FOR UPDATE',
      [businessId, vertical],
    );
    if (!business.rows.length) return { status: 404, error: 'Business not found.' };
    if (business.rows[0].owner_id) {
      return { status: 409, error: 'This business already has an owner. Refresh the list.' };
    }

    const { rows: [account] } = await client.query(
      'SELECT id FROM public.app_users WHERE lower(email)=$1 FOR UPDATE', [email],
    );
    const { rows: [profile] } = await client.query(
      'SELECT id, role, is_super_admin FROM public.profiles WHERE lower(email)=$1 FOR UPDATE', [email],
    );
    if (account?.id !== profile?.id) {
      return { status: 409, error: 'The account and profile do not match. Check the email address.' };
    }
    if (profile) {
      const linked = await client.query('SELECT id FROM public.merchants WHERE owner_id=$1', [profile.id]);
      if (linked.rows.length) return { status: 409, error: 'This account already owns another business.' };
    }

    const decision = await decide(profile);
    if (decision.error) return decision;
    const { passwordHash, full_name, phone } = decision;
    const owner = account || await auth.createUser({ email, passwordHash }, client);
    if (account) {
      await client.query(
        'UPDATE public.app_users SET password_hash=$2, disabled_at=NULL, updated_at=now() WHERE id=$1',
        [owner.id, passwordHash],
      );
    }
    await profiles.upsertProfile({
      id: owner.id, role: 'merchant', email, full_name, mobile_number: phone,
    }, client);
    const link = await client.query(
      'UPDATE public.merchants SET owner_id=$2 WHERE id=$1 AND owner_id IS NULL',
      [businessId, owner.id],
    );
    if (link.rowCount !== 1) throw new Error('Owner link failed');
    return { ownerId: owner.id, email, reusedExistingAccount: Boolean(account) };
  });
}

module.exports = { withOwnerLink };
