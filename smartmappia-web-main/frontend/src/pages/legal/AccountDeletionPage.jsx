import { Link } from 'react-router-dom';
import { COMPANY } from '../../config/company';
import LegalLayout from './LegalLayout';
import { tr } from '../../lib/i18n.js';

// Google Play requires a publicly reachable deletion page for users who have
// already uninstalled and so cannot reach the in-app flow. It has to name the app,
// say exactly what goes and what stays, and give a route that does not need a login.
const DELETED = [
  tr('Your sign in credentials, so the account can no longer be used.'),
  tr('Your profile: full name, email address, mobile number, and WhatsApp number.'),
  tr('Your saved pickup and drop off addresses, and any GPS coordinates stored with them.'),
  tr('Your profile photo.'),
  tr('The contact details and delivery addresses attached to your past bookings and orders.'),
];

const RETAINED = [
  tr('The record that a transaction happened, its amount, and the tax applied. Saudi tax and accounting law requires us to keep these.'),
  tr('Payment confirmations already reviewed by our finance team, for dispute resolution.'),
];

export default function AccountDeletionPage() {
  return (
    <LegalLayout title={tr('Delete your account')}>
      <div className="space-y-6 text-sm leading-relaxed text-brand-grey">
        <p>
          {tr('This page explains how to delete your {name} account and what happens to your data. Deletion is permanent and cannot be undone.', { name: COMPANY.name })}
        </p>

        <section className="space-y-2">
          <h2 className="font-black text-brand-black">{tr('Option 1: delete from the app')}</h2>
          <p>
            {tr('Open {name}, go to {strong}, scroll to the bottom and choose {strong2}. You will be asked to confirm. Your account is removed immediately and you are signed out.', { name: COMPANY.name, strong: <strong>{tr('Profile')}</strong>, strong2: <strong>{tr('Delete Account')}</strong> })}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-black text-brand-black">{tr('Option 2: request deletion by email')}</h2>
          <p>
            {tr('If you have already uninstalled the app, send a deletion request from the email address on your account to {a}. We verify the request and complete the deletion within 30 days.', { a: <a href={`mailto:${COMPANY.email}`} className="underline hover:text-brand-orange">
              {COMPANY.email}
            </a> })}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-black text-brand-black">{tr('What is deleted')}</h2>
          <ul className="list-disc space-y-1 ps-5">
            {DELETED.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-black text-brand-black">{tr('What is kept, and why')}</h2>
          <ul className="list-disc space-y-1 ps-5">
            {RETAINED.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>
            {tr('These retained records are stripped of the details that identify you. They cannot be traced back to you or used to contact you.')}
          </p>
        </section>

        <p>
          {tr('See our {link} for the full description of how we handle personal data.', { link: <Link to="/privacy-policy" className="underline hover:text-brand-orange">
            {tr('Privacy Policy')}
          </Link> })}
        </p>
      </div>
    </LegalLayout>
  );
}
