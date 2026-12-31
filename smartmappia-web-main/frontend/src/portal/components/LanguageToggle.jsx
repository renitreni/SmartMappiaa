// Language controls: the button that sits beside the light/dark button in
// headers, and the choice on the profile page.
import { lang, OTHER_LANGUAGE, setLang, tr } from '../../lib/i18n.js';

export default function LanguageToggle({ className = '' }) {
  return (
    <button
      type="button"
      lang={OTHER_LANGUAGE.id}
      onClick={() => setLang(OTHER_LANGUAGE.id)}
      title={OTHER_LANGUAGE.label}
      aria-label={OTHER_LANGUAGE.label}
      data-language
      className={`inline-flex items-center justify-center h-9 min-w-9 px-2 sm:px-2.5 shrink-0 rounded-xl border border-brand-border bg-white text-[13px] font-bold text-brand-dark hover:text-brand-orange transition-colors cursor-pointer ${className}`}
    >
      <span className="sm:hidden">{OTHER_LANGUAGE.short}</span>
      <span className="max-sm:hidden">{OTHER_LANGUAGE.label}</span>
    </button>
  );
}

const OPTIONS = [{ id: 'en', label: 'English' }, { id: 'ar', label: 'العربية' }];

export function LanguageChoice() {
  return (
    <div role="group" aria-label={tr('Language')} className="grid grid-cols-2 gap-2">
      {OPTIONS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          lang={id}
          aria-pressed={lang === id}
          onClick={() => lang !== id && setLang(id)}
          className={`rounded-xl border px-3 py-3 text-sm font-bold cursor-pointer transition-colors ${
            lang === id
              ? 'border-brand-orange bg-brand-warm text-brand-black'
              : 'border-brand-border bg-white text-brand-grey hover:text-brand-dark'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
