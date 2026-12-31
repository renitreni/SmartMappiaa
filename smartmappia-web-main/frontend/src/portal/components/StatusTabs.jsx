import { tr } from '../../lib/i18n.js';
// The row of status buttons above a list of orders, each with its count.
export default function StatusTabs({ statuses, counts, total, selected, onSelect }) {
  return (
    <div role="group" aria-label={tr('Order status')} className="flex gap-2 overflow-x-auto overscroll-x-contain py-1 md:flex-wrap md:overflow-visible md:py-0">
      {Object.entries({ all: { label: tr('All') }, ...statuses }).map(([id, { label }]) => (
        <button
          key={id}
          type="button"
          aria-pressed={selected === id}
          onClick={() => onSelect(id)}
          className="inline-flex max-md:shrink-0 max-md:whitespace-nowrap min-h-11 items-center gap-2 rounded-xl border border-brand-border bg-white px-3 text-sm font-bold text-brand-dark cursor-pointer hover:border-brand-orange aria-pressed:bg-brand-dark aria-pressed:text-white aria-pressed:border-brand-dark"
        >
          {label}
          <span className="text-xs tabular-nums opacity-80">{id === 'all' ? total : counts.get(id) || 0}</span>
        </button>
      ))}
    </div>
  );
}
