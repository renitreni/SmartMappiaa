// Driver: /driver/earnings. Finished jobs, payments received, and what is due.
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { PortalShell } from '../components/ui';
import DriverRecord from '../components/DriverRecord';
import { tr } from '../../lib/i18n.js';

export default function EarningsPage() {
  const navigate = useNavigate();
  return (
    <PortalShell title={tr('My earnings')} subtitle={tr('Your jobs and payments')} onBack={() => navigate('/driver')}>
      <div className="max-w-xl mx-auto">
        <DriverRecord loadPage={api.driverEarnings} loadJob={api.driverJob} own />
      </div>
    </PortalShell>
  );
}
