import { getEmailError, getNameError } from '../lib/fieldValidation.js';
import { tr } from '../../lib/i18n.js';

export function businessRow(row) {
  const ownerId = row.ownerId ?? row.owner_id ?? row.owner?.id;
  return {
    ...row,
    ownerId,
    owner: row.owner ?? (ownerId ? { email: row.ownerEmail || tr('Linked owner') } : null),
    is_active: row.is_active ?? row.isActive,
    is_featured: row.is_featured ?? row.isFeatured,
    cuisine_type: row.cuisine_type ?? row.cuisineType,
    building_number: row.building_number ?? row.buildingNumber,
    credit_limit: row.credit_limit ?? row.creditLimit,
    credit_used: row.credit_used ?? row.creditUsed,
  };
}

export async function saveBusiness(api, vertical, form) {
  const name = form.name.trim();
  if (!name) throw new Error(tr('Enter a business name.'));
  if (!Number.isFinite(form.lat) || Math.abs(form.lat) > 90 ||
      !Number.isFinite(form.lng) || Math.abs(form.lng) > 180) {
    throw new Error(tr('Select a valid pickup point on the map.'));
  }
  const payload = { ...form, name, is_active: false, is_featured: false };
  const business = vertical === 'shop'
    ? (await api.adminShopCreateStore(payload))?.store
    : (await api.adminFoodCreateMerchant(payload))?.merchant;
  if (!business?.id) throw new Error(tr('Could not confirm the save. Check the list before trying again.'));
  return businessRow({ ...payload, ...business });
}

export async function saveOwner(api, vertical, business, fields, confirmation) {
  const shop = vertical === 'shop';
  const { password } = fields;
  if (!password || password.length < 8 || password.length > 128 || password !== password.trim()) {
    throw new Error(tr('Use 8 to 128 characters with no leading or trailing spaces.'));
  }
  if (business.ownerId) {
    const reset = shop ? api.adminShopSetOwnerPassword : api.adminFoodSetOwnerPassword;
    await reset(business.id, { password });
    return { message: tr('Owner password updated.') };
  }
  const email = fields.email.trim().toLowerCase();
  const full_name = fields.full_name.trim();
  const phone = fields.phone.trim();
  const error = getEmailError(email) || getNameError(full_name, tr('Owner name'));
  if (error) throw new Error(error);
  if (!/^[+\d() .-]+$/.test(phone) || phone.length > 40 || phone.replace(/\D/g, '').length < 7) {
    throw new Error(tr('Enter a valid phone number.'));
  }
  const payload = { email, full_name, phone, password };
  if (confirmation?.email === email) payload.confirm_owner_id = confirmation.ownerId;
  const link = shop ? api.adminShopSetOwner : api.adminFoodSetMerchantOwner;
  try {
    const result = await link(business.id, payload);
    if (!result?.ownerId) throw new Error(tr('Could not confirm the link. Check the business row.'));
    return { message: result.reusedExistingAccount
      ? tr('Existing account linked and password reset.')
      : tr('Owner account created and linked.') };
  } catch (err) {
    if (err.failure_reason === 'owner_confirmation_required' && err.details?.ownerId) {
      return { confirmation: { email, ownerId: err.details.ownerId } };
    }
    throw err;
  }
}
