// Appearance controls: an icon button for headers, and the three-way
// light / dark / system choice for the profile page.
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme';
import { tr } from '../../lib/i18n.js';

export default function ThemeToggle({ className = '' }) {
  const { isDark, setPref } = useTheme();
  const Icon = isDark ? Sun : Moon;
  const label = isDark ? tr('Switch to light mode') : tr('Switch to dark mode');
  return (
    <button
      type="button"
      onClick={() => setPref(isDark ? 'light' : 'dark')}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-xl border border-brand-border bg-white text-brand-grey hover:text-brand-dark transition-colors cursor-pointer ${className}`}
    >
      <Icon className="w-4 h-4" />
    </button>
  );
}

const OPTIONS = [
  { id: 'light', label: tr('Light'), Icon: Sun },
  { id: 'dark', label: tr('Dark'), Icon: Moon },
  { id: 'system', label: tr('System'), Icon: Monitor },
];

export function ThemeChoice() {
  const { pref, setPref } = useTheme();
  return (
    <div role="group" aria-label={tr('Appearance')} className="grid grid-cols-3 gap-2">
      {OPTIONS.map(({ id, label, Icon }) => {
        const active = pref === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => setPref(id)}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-bold cursor-pointer transition-colors ${
              active
                ? 'border-brand-orange bg-brand-warm text-brand-black'
                : 'border-brand-border bg-white text-brand-grey hover:text-brand-dark'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        );
      })}
    </div>
  );
}
