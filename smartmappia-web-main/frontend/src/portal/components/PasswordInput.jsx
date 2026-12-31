import { useState } from 'react';
import { Lock, Eye, EyeOff } from 'lucide-react';
import { tr } from '../../lib/i18n.js';

export const passwordInputClass =
  'w-full bg-white border border-brand-border rounded-xl ps-11 pe-11 py-3 text-brand-dark text-sm ' +
  'focus:outline-none focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/15 transition-all';

export default function PasswordInput({
  value,
  onChange,
  placeholder,
  autoComplete,
  hasError = false,
  required = false,
  className = '',
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Lock className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-grey pointer-events-none" />
      <input
        type={visible ? 'text' : 'password'}
        className={`${passwordInputClass} ${hasError ? 'border-red-300 ring-2 ring-red-100' : ''} ${className}`}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        aria-invalid={hasError ? 'true' : undefined}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? tr('Hide password') : tr('Show password')}
        className="absolute end-0.5 top-1/2 -translate-y-1/2 size-11 grid place-items-center text-brand-grey hover:text-brand-orange transition-colors cursor-pointer"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}
