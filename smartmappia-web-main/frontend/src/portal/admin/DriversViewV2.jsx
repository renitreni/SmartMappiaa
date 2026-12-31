// ---------------------------------------------------------------------
// Admin Drivers — approve signups, review documents, collect cash commission
// ---------------------------------------------------------------------
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  FileText,
  UserPlus,
  UserCheck,
  Users,
  Wallet,
  Inbox,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/api';
import { Card, btnGhost, btnPrimary } from '../components/ui';
import DriverPayPanel from './DriverPayPanel';
import DriverDocuments from './DriverDocuments';
import { DataTable, createColumn } from '../components/DataTable';
import { notifySuccess, notifyError, confirmAction } from '../lib/notify';
import { LOCALE, tr } from '../../lib/i18n.js';

const FILTERS = [
  { id: 'pending', label: tr('Waiting'), hint: tr('Cannot go online yet'), icon: UserPlus },
  { id: 'all', label: tr('All'), hint: tr('Every driver account'), icon: Users },
  { id: 'approved', label: tr('Approved'), hint: tr('Can take rides'), icon: UserCheck },
];

const EMPTY = {
  pending: { title: tr('No one waiting'), desc: tr('New driver signups show up here until you verify their documents and approve them.'), icon: Sparkles },
  all: { title: tr('No drivers yet'), desc: tr('When someone signs up as a driver, they will appear in this list.'), icon: Inbox },
  approved: { title: tr('No approved drivers'), desc: tr('Drivers you approve can go online and take pick & drop rides.'), icon: UserCheck },
};

function money(n) {
  const v = Number(n) || 0;
  return tr('SAR {amount}', { amount: v.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) });
}

function initials(name, email) {
  const source = String(name || email || '?').trim();
  const parts = source.split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]).join('').toUpperCase() || '?';
}

function StatCard({ icon: Icon, label, value, hint, accent, onClick }) {
  const accents = {
    amber: 'bg-amber-50 text-amber-700',
    green: 'bg-emerald-50 text-emerald-600',
    orange: 'bg-brand-orange/12 text-brand-orange',
  };
  const inner = (
    <>
      {Icon && (
        <span className={`w-10 h-10 rounded-xl flex items-center justify-center mb-2 ${accent && accents[accent] || 'bg-brand-muted text-brand-dark'}`}>
          <Icon className="w-4 h-4" />
        </span>
      )}
      <p className="text-[11px] font-bold text-brand-grey uppercase tracking-wider">{label}</p>
      <p className="text-lg sm:text-xl font-black text-brand-black tabular-nums mt-1 break-words">{value}</p>
      {hint && <p className="text-[11px] text-brand-grey mt-1">{hint}</p>}
    </>
  );
  const cls = 'p-4 min-w-0 text-start w-full h-full';
  if (onClick) {
    return (
      <Card className="overflow-hidden min-w-0">
        <button type="button" onClick={onClick} className={`${cls} cursor-pointer hover:bg-brand-muted/40`}>
          {inner}
        </button>
      </Card>
    );
  }
  return <Card className={cls}>{inner}</Card>;
}

export default function DriversViewV2({ scope, setScope }) {
  const filter = FILTERS.some(item => item.id === scope) ? scope : 'pending';
  const [expandedId, setExpandedId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [revision, setRevision] = useState(0);
  const [stats, setStats] = useState(null);
  const [cash, setCash] = useState(null);
  useEffect(() => {
    let active = true;
    api.adminStats().then(res => { if (active) setStats(res.drivers); })
      .catch(() => { if (active) setStats(null); });
    api.adminDriverCash().then(res => { if (active) setCash(res.totalOwed); })
      .catch(() => { if (active) setCash(null); });
    return () => { active = false; };
  }, [revision]);

  const columns = useMemo(() => [
    createColumn('id', { header: 'ID', width: '80px', sticky: 'left', className: 'font-mono text-xs' }),
    createColumn('full_name', { header: tr('Name'), width: '200px', card: 'title', render: (v, row) => (
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-brand-orange/20 flex items-center justify-center font-bold text-sm">{initials(row.full_name, row.email)}</div>
        <div className="min-w-0">
          <p className="font-bold text-brand-black truncate">{row.full_name || tr('Unnamed driver')}</p>
          <p className="text-xs text-brand-grey truncate">{row.email}</p>
        </div>
      </div>
    )}),
    createColumn('phone', { header: tr('Phone'), type: 'phone', width: '140px' }),
    createColumn('vehicle_type', { header: tr('Vehicle'), width: '140px', render: (v, row) => v ? `${tr(v)} ${row.vehicle_plate || ''}`.trim() : '—' }),
    createColumn('status', {
      header: tr('Status'),
      type: 'badge',
      width: '130px',
      badgeMap: {
        approved: 'success',
        pending: 'warning',
      },
    }),
    createColumn('verification_status', {
      header: tr('Verification'),
      type: 'badge',
      width: '130px',
      badgeMap: {
        approved: 'success',
        submitted: 'warning',
        pending: 'warning',
        rejected: 'danger',
        expired: 'danger',
        none: 'neutral',
      },
    }),
    createColumn('cash_owed', { header: tr('Cash Owed'), type: 'currency', width: '130px', render: (value) => money(value) }),
    createColumn('created_at', { header: tr('Joined'), type: 'date', format: 'relative', width: '130px' }),
    createColumn('actions', {
      header: tr('Actions'),
      type: 'actions',
      width: '160px',
      sticky: 'right',
      render: (_value, row) => {
        const open = expandedId === row.id;
        return (
          <button type="button" aria-expanded={open} onClick={() => setExpandedId(open ? null : row.id)}
            className={`${btnGhost} !px-3 !py-2 !text-xs whitespace-nowrap`}>
            <FileText className="w-4 h-4" /> {open ? tr('Hide documents') : tr('Check documents')}
            <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        );
      },
    }),
  ], [expandedId]);

  const filterFields = useMemo(() => [
    { key: 'driver_approved', label: tr('Approved'), filterType: 'boolean' },
    { key: 'driver_verification_status', label: tr('Verification'), filterType: 'select', options: [
      { value: '', label: tr('All') },
      { value: 'approved', label: tr('Approved') },
      { value: 'submitted', label: tr('Submitted') },
      { value: 'pending', label: tr('Pending') },
      { value: 'rejected', label: tr('Rejected') },
      { value: 'expired', label: tr('Expired') },
      { value: 'none', label: tr('None') },
    ]},
  ], []);

  const fetchDrivers = useCallback(async (params) => {
    const queryParams = { ...params };
    if (filter === 'pending') {
      queryParams.filters = { ...queryParams.filters, driver_approved: false };
    } else if (filter === 'approved') {
      queryParams.filters = { ...queryParams.filters, driver_approved: true };
    }
    
    const res = await api.adminDrivers(queryParams);
    return {
      data: res.data.map(row => ({
        ...row, phone: row.mobile_number || row.whatsapp_number,
      })),
      pagination: res.pagination,
      sort: res.sort,
      filters: res.filters,
    };
  }, [filter]);

  const handleApproval = async (driverId, approved) => {
    setBusyId(driverId);
    try {
      await api.adminApproveDriver(driverId, approved);
      setRevision(n => n + 1);
      notifySuccess(approved ? tr('Driver approved') : tr('Driver approval revoked'));
    } catch {
      notifyError(tr('Failed to update approval'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRowClick = (row) => {
    // Toggle expanded row for documents
    setExpandedId(expandedId === row.id ? null : row.id);
  };

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-sm:[&>:last-child]:col-span-2">
        <StatCard icon={UserPlus} label={tr('Waiting')} value={stats?.pending ?? '\u2014'} hint={tr('Need review')} accent="amber" />
        <StatCard icon={UserCheck} label={tr('Approved')} value={stats?.approved ?? '\u2014'} hint={tr('Can take rides')} accent="green" />
        <StatCard icon={Wallet} label={tr('Cash Owed')} value={cash == null ? '\u2014' : money(cash)} hint={tr('To collect')} accent="orange" />
      </div>

      <DriverPayPanel onChange={() => setRevision(n => n + 1)} />

      {/* Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-3 px-3 sm:-mx-5 sm:px-5 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 xl:mx-0 xl:px-0 no-scrollbar">
        {FILTERS.map((filterTab) => (
          <button
            key={filterTab.id}
            type="button"
            onClick={() => setScope(filterTab.id)}
            className={`snap-start shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold border cursor-pointer ${filter === filterTab.id ? 'bg-brand-black text-white border-brand-black' : 'bg-white text-brand-grey border-brand-border'}`}
          >
            <filterTab.icon className="w-4 h-4" />
            <span>{filterTab.label}</span>
          </button>
        ))}
      </div>

      {/* DataTable */}
      <DataTable
        columns={columns}
        key={filter}
        refreshKey={revision}
        onRowClick={handleRowClick}
        fetchFn={fetchDrivers}
        rowKey="id"
        serverSide={true}
        initialPage={1}
        initialLimit={25}
        initialSortBy="created_at"
        initialSortOrder="desc"
        initialFilters={{}}
        showExport={true}
        exportFilename="drivers"
        filterFields={filter === 'all' ? filterFields : filterFields.slice(1)}
        maxHeight="70vh"
        emptyMessage={EMPTY[filter].title}
        emptyIcon={EMPTY[filter].icon}
        expandable={true}
        expandedRows={expandedId ? new Set([expandedId]) : new Set()}
        onToggleExpand={(id) => setExpandedId(expandedId === id ? null : id)}
        renderExpanded={(row) => (
          <div className="space-y-5 whitespace-normal">
            <DriverDocuments driverId={row.id} driverName={row.full_name || row.email}
              onChanged={() => setRevision(n => n + 1)} />
            <button type="button" className={`${row.driver_approved ? btnGhost : btnPrimary} w-full sm:w-auto`} disabled={busyId !== null}
              onClick={async () => {
                if (await confirmAction({ title: row.driver_approved ? tr('Revoke driver approval?') : tr('Approve driver?'), text: row.full_name || row.email })) handleApproval(row.id, !row.driver_approved);
              }}>
              {row.driver_approved ? tr('Revoke approval') : tr('Approve driver')}
            </button>
          </div>
        )}
      />
    </div>
  );
}
