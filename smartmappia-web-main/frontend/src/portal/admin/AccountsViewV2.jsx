// ---------------------------------------------------------------------
// Admin — All User Accounts using DataTable component
// Full CRUD: view, filter, change role, deactivate/reactivate, reset password.
// ---------------------------------------------------------------------
import { useCallback, useMemo, useState } from 'react';
import {
  User,
  Lock,
  RotateCcw,
  UserX,
} from 'lucide-react';
import { api } from '../lib/api';
import { notifySuccess, notifyWarning, notifyError, confirmAction } from '../lib/notify';
import { DataTable, createColumn } from '../components/DataTable';
import { Badge } from '@/components/ui/badge';
import { btnPrimary, inputClass } from '../components/ui';
import { AdminActionDialog } from './AdminActionDialog';
import { tr } from '../../lib/i18n.js';

const ROLE_OPTIONS = [
  { value: 'passenger', label: tr('Passenger') },
  { value: 'driver', label: tr('Driver') },
  { value: 'merchant', label: tr('Merchant') },
  { value: 'admin', label: tr('Admin') },
];

const STATUS_OPTIONS = [
  { value: '', label: tr('All Status') },
  { value: 'active', label: tr('Active') },
  { value: 'disabled', label: tr('Disabled') },
];

// Filter fields for the header
const filterFields = [
  { key: 'role', label: tr('Role'), filterType: 'select', options: ROLE_OPTIONS },
  { key: 'status', label: tr('Status'), filterType: 'select', options: STATUS_OPTIONS },
];

function PasswordModal({ password, email, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-6 animate-in fade-in zoom-in-95">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">{tr('Password for {email}', { email })}</h3>
            <p className="text-sm text-gray-500 mt-1">
              {tr('This is shown once and is not stored anywhere. Copy it now and give it to them privately, then have them change it on first login.')}
            </p>
          </div>
        </div>
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-4">
          <code className="font-mono text-base break-all select-all" id="generated-password">
            {password}
          </code>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(password).then(
                () => notifySuccess(tr('Password copied')),
                () => notifyError(tr('Could not copy. Select the text and copy it by hand.'))
              );
            }}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            {tr('Copy Password')}
          </button>
          <button type="button" onClick={onClose} className="flex-1 px-4 py-2 bg-brand-orange text-white rounded-lg text-sm font-medium hover:bg-brand-orange/90">
            {tr('Done')}
          </button>
        </div>
      </div>
    </div>
  );
}

function RoleSelect({ user, onChange }) {
  if (user.role === 'admin') return <Badge>{tr('Admin')}</Badge>;
  return (
    <select
      value={user.role}
      onChange={(event) => onChange(user.id, event.target.value)}
      className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-orange focus:border-brand-orange"
    >
      {ROLE_OPTIONS.map((opt) => (
        <option disabled={opt.value === 'admin'} key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

// The switch for one admin. Only admins check receipts, so other roles have none.
function ReceiptAlerts({ user, onEdit, onOff }) {
  if (user.role !== 'admin') return <span className="text-brand-grey">-</span>;
  const email = user.receipt_alert_email;
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={!!email}
        aria-label={tr('Receipt alerts for {full_name}', { full_name: user.full_name || user.email })}
        onClick={() => (email ? onOff(user) : onEdit(user))}
        className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 ${email ? 'bg-emerald-600' : 'bg-gray-400'}`}
      >
        <span className={`absolute start-0.5 top-0.5 size-5 rounded-full bg-[#fff] transition-transform ${email ? 'translate-x-5 rtl:-translate-x-5' : ''}`} />
      </button>
      {email ? (
        <button type="button" onClick={() => onEdit(user)} title={tr('Change the email')}
          className="min-w-0 cursor-pointer truncate text-sm text-brand-dark underline underline-offset-2">
          {email}
        </button>
      ) : <span className="text-sm text-brand-grey">{tr('Off')}</span>}
    </div>
  );
}

function ReceiptAlertsDialog({ user, close, saved }) {
  const [email, setEmail] = useState(user.receipt_alert_email || user.email || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.adminSetReceiptAlerts(user.id, email.trim());
      if (res.emailSent) notifySuccess(tr('Receipt alerts are on. A test email was sent to {receipt_alert_email}.', { receipt_alert_email: res.receipt_alert_email }));
      else if (!res.emailReady) notifyWarning(tr('Receipt alerts are on'), tr('Email is still being set up. For now, alerts show on the website.'));
      else notifyError(tr('Receipt alerts are on, but the test email could not be sent. Check the address. Alerts still show on the website.'));
      saved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <AdminActionDialog title={tr('Receipt alerts for {full_name}', { full_name: user.full_name || user.email })} close={close}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-brand-grey">
          {tr('Sends an alert each time a customer uploads a payment receipt, in the app and by email.')}
        </p>
        <label className="block text-sm font-semibold">
          {tr('Send emails to')}
          <input type="email" required maxLength={200} value={email} autoComplete="off"
            onChange={(event) => setEmail(event.target.value)} className={`${inputClass} mt-1.5 font-normal`} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? tr('Saving...') : user.receipt_alert_email ? tr('Save') : tr('Turn on')}
        </button>
      </form>
    </AdminActionDialog>
  );
}

async function turnOffAlerts(user) {
  const confirmed = await confirmAction({
    title: tr('Turn off receipt alerts'),
    text: tr('{full_name} will no longer be told when a customer uploads a receipt.', { full_name: user.full_name || user.email }),
    confirmText: tr('Turn off'),
  });
  if (!confirmed) return false;
  try {
    await api.adminSetReceiptAlerts(user.id, null);
    notifySuccess(tr('Receipt alerts are off'));
    return true;
  } catch (err) {
    notifyError(err.message);
    return false;
  }
}

export default function AccountsViewV2() {
  const [revision, setRevision] = useState(0);
  const [passwordModal, setPasswordModal] = useState(null);
  const [alertsUser, setAlertsUser] = useState(null);

  // Define columns using the new column system
  const columns = useMemo(() => [
    createColumn('id', { header: 'ID', type: 'text', width: '80px', maxWidth: 120, sticky: 'left', className: 'font-mono text-xs' }),
    createColumn('email', { header: tr('Email'), card: 'wide', type: 'email', width: '250px', maxWidth: 280, sticky: 'left' }),
    createColumn('full_name', { header: tr('Name'), card: 'title', width: '200px' }),
    createColumn('role', {
      header: tr('Role'),
      type: 'badge',
      width: '130px',
      badgeMap: {
        passenger: 'neutral',
        driver: 'info',
        merchant: 'warning',
        admin: 'success',
      },
      filterable: true,
      filterType: 'select',
      render: (value, row) => (
        <RoleSelect user={row} onChange={handleRoleChange} />
      ),
    }),
    createColumn('status', {
      header: tr('Status'),
      type: 'badge',
      width: '120px',
      badgeMap: {
        active: 'success',
        disabled: 'danger',
      },
      filterable: true,
      filterType: 'select',
    }),
    createColumn('receipt_alert_email', {
      header: tr('Receipt alerts'),
      card: 'wide',
      width: '260px',
      maxWidth: 280,
      sortable: false,
      render: (_value, row) => (
        <ReceiptAlerts user={row} onEdit={setAlertsUser}
          onOff={async (user) => { if (await turnOffAlerts(user)) setRevision(n => n + 1); }} />
      ),
    }),
    createColumn('last_login_at', { header: tr('Last Login'), type: 'date', width: '140px', format: 'relative' }),
    createColumn('actions', {
      header: tr('Actions'),
      type: 'actions',
      width: '200px',
      sticky: 'right',
      actions: [
        {
          label: tr('Reset Password'),
          icon: Lock,
          onClick: async (row) => {
            try {
              const res = await api.adminResetUserPassword(row.id);
              setPasswordModal({ password: res.password, email: res.email });
            } catch {
              // Error already shown
            }
          },
        },
        {
          label: tr('Deactivate'),
          icon: UserX,
          variant: 'destructive',
          onClick: async (row) => {
            const confirmed = await confirmAction({
              title: tr('Deactivate Account'),
              text: tr('Are you sure you want to deactivate {full_name}? They will not be able to sign in.', { full_name: row.full_name || row.email }),
              confirmText: tr('Deactivate'),
              variant: 'destructive',
            });
            if (!confirmed) return;
            try {
              await api.adminDeactivateUser(row.id);
              setRevision(n => n + 1);
              notifySuccess(tr('Account deactivated'));
            } catch {
              // Error already shown
            }
          },
          disabled: (row) => row.env_managed || row.protected_super_admin || row.status === 'disabled',
        },
        {
          label: tr('Reactivate'),
          icon: RotateCcw,
          onClick: async (row) => {
            const confirmed = await confirmAction({
              title: tr('Reactivate Account'),
              text: tr('Reactivate {full_name}? They will be able to sign in again.', { full_name: row.full_name || row.email }),
              confirmText: tr('Reactivate'),
            });
            if (!confirmed) return;
            try {
              await api.adminReactivateUser(row.id);
              setRevision(n => n + 1);
              notifySuccess(tr('Account reactivated'));
            } catch {
              // Error already shown
            }
          },
          disabled: (row) => row.env_managed || row.status !== 'disabled',
        },
      ],
    }),
  ], []);

  // Fetch function for useDataTable
  const fetchUsers = useCallback(async (params) => {
    const queryParams = {
      page: params.page,
      limit: params.limit,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      search: params.search,
      role: params.filters?.role,
      status: params.filters?.status,
    };
    const res = await api.adminListUsers(queryParams);
    return {
      data: (res.data ?? res.users ?? []).map(userData => ({
        ...userData,
        status: userData.disabled_at ? 'disabled' : 'active',
        env_managed: userData.env_managed,
      })),
      pagination: {
        total: res.total,
        totalPages: res.totalPages,
        page: res.page,
        limit: res.limit,
      },
    };
  }, []);

  const handleRoleChange = async (userId, newRole) => {
    try {
      await api.adminUpdateUserRole(userId, newRole);
      setRevision(n => n + 1);
      notifySuccess(tr('Role updated to {newRole}', { newRole }));
    } catch {
      // Error already shown by api client
    }
  };

  return (
    <div className="space-y-4">
      <DataTable
        refreshKey={revision}
        columns={columns}
        fetchFn={fetchUsers}
        rowKey="id"
        serverSide={true}
        initialPage={1}
        initialLimit={25}
        initialSortBy="created_at"
        initialSortOrder="desc"
        initialFilters={{ role: '', status: '' }}
        selectable={false}
        expandable={false}
        showExport={true}
        exportFilename="accounts"
        filterFields={filterFields}
        maxHeight="70vh"
        emptyMessage={tr('No accounts found')}
        emptyIcon={User}
      />
      {alertsUser && (
        <ReceiptAlertsDialog
          user={alertsUser}
          close={() => setAlertsUser(null)}
          saved={() => { setAlertsUser(null); setRevision(n => n + 1); }}
        />
      )}
      {passwordModal && (
        <PasswordModal
          password={passwordModal.password}
          email={passwordModal.email}
          onClose={() => setPasswordModal(null)}
        />
      )}
    </div>
  );
}
