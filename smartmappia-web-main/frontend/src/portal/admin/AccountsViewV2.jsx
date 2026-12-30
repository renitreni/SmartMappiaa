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

const ROLE_OPTIONS = [
  { value: 'passenger', label: 'Passenger' },
  { value: 'driver', label: 'Driver' },
  { value: 'merchant', label: 'Merchant' },
  { value: 'admin', label: 'Admin' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'active', label: 'Active' },
  { value: 'disabled', label: 'Disabled' },
];

// Filter fields for the header
const filterFields = [
  { key: 'role', label: 'Role', filterType: 'select', options: ROLE_OPTIONS },
  { key: 'status', label: 'Status', filterType: 'select', options: STATUS_OPTIONS },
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
            <h3 className="text-lg font-semibold text-gray-900">Password for {email}</h3>
            <p className="text-sm text-gray-500 mt-1">
              This is shown once and is not stored anywhere. Copy it now and give it to them
              privately, then have them change it on first login.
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
                () => notifySuccess('Password copied'),
                () => notifyError('Could not copy. Select the text and copy it by hand.')
              );
            }}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Copy Password
          </button>
          <button type="button" onClick={onClose} className="flex-1 px-4 py-2 bg-brand-orange text-white rounded-lg text-sm font-medium hover:bg-brand-orange/90">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function RoleSelect({ user, onChange }) {
  if (user.role === 'admin') return <Badge>Admin</Badge>;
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
        aria-label={`Receipt alerts for ${user.full_name || user.email}`}
        onClick={() => (email ? onOff(user) : onEdit(user))}
        className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 ${email ? 'bg-emerald-600' : 'bg-gray-400'}`}
      >
        <span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-[#fff] transition-transform ${email ? 'translate-x-5' : ''}`} />
      </button>
      {email ? (
        <button type="button" onClick={() => onEdit(user)} title="Change the email"
          className="min-w-0 cursor-pointer truncate text-sm text-brand-dark underline underline-offset-2">
          {email}
        </button>
      ) : <span className="text-sm text-brand-grey">Off</span>}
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
      if (res.emailSent) notifySuccess(`Receipt alerts are on. A test email was sent to ${res.receipt_alert_email}.`);
      else if (!res.emailReady) notifyWarning('Receipt alerts are on', 'Email is still being set up. For now, alerts show on the website.');
      else notifyError('Receipt alerts are on, but the test email could not be sent. Check the address. Alerts still show on the website.');
      saved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <AdminActionDialog title={`Receipt alerts for ${user.full_name || user.email}`} close={close}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-brand-grey">
          Sends an alert each time a customer uploads a payment receipt, in the app and by email.
        </p>
        <label className="block text-sm font-semibold">
          Send emails to
          <input type="email" required maxLength={200} value={email} autoComplete="off"
            onChange={(event) => setEmail(event.target.value)} className={`${inputClass} mt-1.5 font-normal`} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? 'Saving...' : user.receipt_alert_email ? 'Save' : 'Turn on'}
        </button>
      </form>
    </AdminActionDialog>
  );
}

async function turnOffAlerts(user) {
  const confirmed = await confirmAction({
    title: 'Turn off receipt alerts',
    text: `${user.full_name || user.email} will no longer be told when a customer uploads a receipt.`,
    confirmText: 'Turn off',
  });
  if (!confirmed) return false;
  try {
    await api.adminSetReceiptAlerts(user.id, null);
    notifySuccess('Receipt alerts are off');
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
    createColumn('email', { header: 'Email', card: 'wide', type: 'email', width: '250px', maxWidth: 280, sticky: 'left' }),
    createColumn('full_name', { header: 'Name', card: 'title', width: '200px' }),
    createColumn('role', {
      header: 'Role',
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
      header: 'Status',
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
      header: 'Receipt alerts',
      card: 'wide',
      width: '260px',
      maxWidth: 280,
      sortable: false,
      render: (_value, row) => (
        <ReceiptAlerts user={row} onEdit={setAlertsUser}
          onOff={async (user) => { if (await turnOffAlerts(user)) setRevision(n => n + 1); }} />
      ),
    }),
    createColumn('last_login_at', { header: 'Last Login', type: 'date', width: '140px', format: 'relative' }),
    createColumn('actions', {
      header: 'Actions',
      type: 'actions',
      width: '200px',
      sticky: 'right',
      actions: [
        {
          label: 'Reset Password',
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
          label: 'Deactivate',
          icon: UserX,
          variant: 'destructive',
          onClick: async (row) => {
            const confirmed = await confirmAction({
              title: 'Deactivate Account',
              text: `Are you sure you want to deactivate ${row.full_name || row.email}? They will not be able to sign in.`,
              confirmText: 'Deactivate',
              variant: 'destructive',
            });
            if (!confirmed) return;
            try {
              await api.adminDeactivateUser(row.id);
              setRevision(n => n + 1);
              notifySuccess('Account deactivated');
            } catch {
              // Error already shown
            }
          },
          disabled: (row) => row.env_managed || row.protected_super_admin || row.status === 'disabled',
        },
        {
          label: 'Reactivate',
          icon: RotateCcw,
          onClick: async (row) => {
            const confirmed = await confirmAction({
              title: 'Reactivate Account',
              text: `Reactivate ${row.full_name || row.email}? They will be able to sign in again.`,
              confirmText: 'Reactivate',
            });
            if (!confirmed) return;
            try {
              await api.adminReactivateUser(row.id);
              setRevision(n => n + 1);
              notifySuccess('Account reactivated');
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
      notifySuccess(`Role updated to ${newRole}`);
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
        emptyMessage="No accounts found"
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
