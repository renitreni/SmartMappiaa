// Driver: /driver/earnings. Finished jobs, payments received, and what is due.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { PortalShell, Card, Spinner } from '../components/ui';
import DriverRecord from '../components/DriverRecord';

export default function EarningsPage() {
  const navigate = useNavigate();
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api.driverEarnings()
      .then((data) => { if (alive) setRecord(data); })
      .catch((err) => { if (alive) setError(err.message || 'Could not load your earnings.'); });
    return () => { alive = false; };
  }, []);

  return (
    <PortalShell title="My earnings" subtitle="Your jobs and payments" onBack={() => navigate('/driver')}>
      <div className="max-w-xl mx-auto">
        {error && <Card className="p-4"><p role="alert" className="text-sm text-red-700">{error}</p></Card>}
        {!record && !error && <div className="flex justify-center py-20"><Spinner className="!w-8 !h-8" /></div>}
        {record && <DriverRecord record={record} own />}
      </div>
    </PortalShell>
  );
}
