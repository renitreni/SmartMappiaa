'use strict';

const { validateBody, emailError, nameError } = require('../lib/validate');

function canEditOwner(req) {
  return req.profile?.is_super_admin === true || req.profile?.is_super_admin === 1;
}

const ownerFields = {
  ownerId: { type: 'string', required: true, maxLength: 36 },
  full_name: { type: 'string', required: true, maxLength: 120 },
  email: { type: 'string', required: true, maxLength: 200 },
  phone: { type: 'string', maxLength: 40, nullable: true },
};

function registerOwnerRoutes(router, database, logAudit, config) {
  const path = '/merchants/:id/owner-details';
  function requireSuper(req, res, next) {
    if (!canEditOwner(req)) return res.status(403).json({ error: 'Super admin access required.' });
    res.set('Cache-Control', 'no-store');
    return next();
  }

  async function load(client, id, lock = false) {
    const { rows } = await client.query(
      `SELECT p.id, p.full_name, p.mobile_number AS phone, u.email
       FROM public.merchants m
       JOIN public.profiles p ON p.id=m.owner_id
       JOIN public.app_users u ON u.id=p.id
       WHERE m.id=$1 AND m.vertical IN ('food','shop') AND p.role='merchant'
         AND p.is_super_admin=false${lock ? ' FOR UPDATE' : ''}`, [id]);
    return rows[0];
  }

  router.get(path, requireSuper, async (req, res) => {
    try {
      const owner = await load(database, req.params.id);
      if (!owner) return res.status(404).json({ error: 'No linked merchant owner found.' });
      return res.json({ owner });
    } catch (err) {
      console.error('Load merchant owner failed', err.code);
      return res.status(500).json({ error: 'Could not load owner details.' });
    }
  });

  router.patch(path, requireSuper, validateBody(ownerFields), async (req, res) => {
    const { ownerId, full_name } = req.body;
    const email = req.body.email.trim().toLowerCase();
    const phone = req.body.phone?.trim() || null;
    const error = emailError(email) || nameError(full_name, 'Owner name');
    if (error) return res.status(400).json({ error });
    if (phone && (!/^[+\d() .-]+$/.test(phone) || phone.replace(/\D/g, '').length < 7)) {
      return res.status(400).json({ error: 'Enter a valid phone number.' });
    }
    const conflict = 'That email is already in use.';
    try {
      const problem = await database.transaction(async client => {
        const current = await load(client, req.params.id, true);
        if (!current || current.id !== ownerId) {
          return 'The linked owner changed. Refresh the list and try again.';
        }
        if (config.adminEmails.includes(email) || config.adminEmails.includes(current.email.toLowerCase())) {
          return 'This email is reserved for an admin account.';
        }
        if (email !== current.email) {
          const used = await client.query(
            `SELECT id FROM public.app_users WHERE lower(email)=$1 AND id<>$2
             UNION ALL SELECT id FROM public.profiles WHERE lower(email)=$1 AND id<>$2`,
            [email, ownerId]);
          if (used.rows.length) return conflict;
          await client.query('UPDATE public.app_users SET email=$1, updated_at=now() WHERE id=$2', [email, ownerId]);
        }
        await client.query(
          'UPDATE public.profiles SET full_name=$1, email=$2, mobile_number=$3, updated_at=now() WHERE id=$4',
          [full_name.trim(), email, phone, ownerId]);
        return null;
      });
      if (problem) return res.status(409).json({ error: problem });
      await logAudit({ actorId: req.adminId, action: 'merchant.owner_updated',
        resourceType: 'merchant', resourceId: req.params.id, meta: { ownerId } });
      return res.json({ ok: true });
    } catch (err) {
      if (err.code === '23505' || err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return res.status(409).json({ error: conflict });
      }
      console.error('Update merchant owner failed', err.code);
      return res.status(500).json({ error: 'Could not save owner details.' });
    }
  });
}

module.exports = { registerOwnerRoutes, canEditOwner };
