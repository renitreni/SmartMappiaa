import { tr } from '../../lib/i18n.js';
export default function CategoryFilter({ options, selected, onChange, total, visible }) {
  if (options.length === 0) return null;

  return (
    <div className="mb-4" aria-label={tr('Filter items by category')}>
      <div className="flex flex-wrap gap-2">
        {[{ value: 'all', label: tr('All'), count: total }, ...options].map(({ value, label, count }) => (
          <button
            key={value}
            type="button"
            aria-pressed={selected === value}
            onClick={() => onChange(value)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${selected === value
              ? 'border-brand-orange bg-brand-orange text-white'
              : 'border-brand-border bg-white text-brand-grey hover:border-brand-orange hover:text-brand-orange'}`}
          >
            {label} ({count})
          </button>
        ))}
      </div>
      {selected !== 'all' && <p className="mt-2 text-xs text-brand-grey">{tr('Showing {visible} of {total} items', { visible, total })}</p>}
    </div>
  );
}
