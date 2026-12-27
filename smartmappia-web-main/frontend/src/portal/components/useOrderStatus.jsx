import { useState } from 'react';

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
      <div role="group" aria-label="Order status" className="flex gap-2 overflow-x-auto overscroll-x-contain py-1 md:flex-wrap md:overflow-visible md:py-0">
        {Object.entries({ all: { label: 'All' }, ...statuses }).map(([id, { label }]) => (
          <button
            key={id}
            type="button"
            aria-pressed={selected === id}
            onClick={() => setStatus(id)}
            className="inline-flex max-md:shrink-0 max-md:whitespace-nowrap min-h-11 items-center gap-2 rounded-xl border border-brand-border bg-white px-3 text-sm font-bold text-brand-dark cursor-pointer hover:border-brand-orange aria-pressed:bg-brand-dark aria-pressed:text-white aria-pressed:border-brand-dark"
          >
            {label}
            <span className="text-xs tabular-nums opacity-80">{id === 'all' ? orders?.length || 0 : counts.get(id) || 0}</span>
          </button>
        ))}
      </div>
      {selected !== 'all' && !visible.length && (
        <p role="status" className="mt-4 text-center text-sm text-brand-grey">
          No orders match this status. <button type="button" className="font-bold underline" onClick={() => setStatus('all')}>Show all</button>
        </p>
      )}
    </div>
  );
  return { visible, navigation, reset: () => setStatus('all') };
}
