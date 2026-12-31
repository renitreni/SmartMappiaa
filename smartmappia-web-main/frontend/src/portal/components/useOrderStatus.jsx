import { useState } from 'react';
import StatusTabs from './StatusTabs';
import { tr } from '../../lib/i18n.js';

export function useOrderStatus(orders, statuses) {
  const [status, setStatus] = useState('all');
  const counts = new Map();
  for (const order of orders || []) {
    counts.set(order.status, (counts.get(order.status) || 0) + 1);
  }
  const selected = Object.hasOwn(statuses, status) ? status : 'all';
  const visible = (orders || []).filter(order => selected === 'all' || order.status === selected);
  const navigation = (
    <div className="mb-4">
      <StatusTabs statuses={statuses} counts={counts} total={orders?.length || 0} selected={selected} onSelect={setStatus} />
      {selected !== 'all' && !visible.length && (
        <p role="status" className="mt-4 text-center text-sm text-brand-grey">
          {tr('No orders match this status.')} <button type="button" className="font-bold underline" onClick={() => setStatus('all')}>{tr('Show all')}</button>
        </p>
      )}
    </div>
  );
  return { visible, navigation };
}
