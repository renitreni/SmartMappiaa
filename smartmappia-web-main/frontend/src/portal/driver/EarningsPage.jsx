// Driver: /driver/earnings. Finished jobs, payments received, and what is due.
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { PortalShell } from '../components/ui';
import DriverRecord from '../components/DriverRecord';

export default function EarningsPage() {
  const navigate = useNavigate();
  return (
    <PortalShell title="My earnings" subtitle="Your jobs and payments" onBack={() => navigate('/driver')}>
      <div className="max-w-xl mx-auto">
        <DriverRecord loadPage={api.driverEarnings} loadJob={api.driverJob} own />
      </div>
    </PortalShell>
  );
}
