// Page buttons under a long list. Hidden when everything fits on one page.
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { tr } from '../../lib/i18n.js';

export default function Pager({ pagination, onPage, busy = false }) {
  const { page, pageSize, total, totalPages } = pagination;
  if (totalPages <= 1) return null;
  const button = (label, to, Icon) => (
    <button type="button" aria-label={label} onClick={() => onPage(to)}
      disabled={busy || to < 1 || to > totalPages || to === page}
      className="w-11 h-11 inline-flex items-center justify-center rounded-xl border border-brand-border bg-white text-brand-dark cursor-pointer hover:border-brand-orange disabled:opacity-40 disabled:cursor-default disabled:hover:border-brand-border">
      <Icon className="w-4 h-4" aria-hidden="true" />
    </button>
  );
  return (
    <nav aria-label={tr('Pages')} className="flex flex-col items-center gap-2">
      <div className="flex items-center gap-2">
        {button(tr('First page'), 1, ChevronsLeft)}
        {button(tr('Previous page'), page - 1, ChevronLeft)}
        <span aria-live="polite" className="px-2 text-sm font-bold text-brand-dark tabular-nums whitespace-nowrap">
          {tr('Page {page} of {totalPages}', { page, totalPages })}
        </span>
        {button(tr('Next page'), page + 1, ChevronRight)}
        {button(tr('Last page'), totalPages, ChevronsRight)}
      </div>
      <p className="text-xs text-brand-grey tabular-nums">
        {tr('{page} to {page2} of {total}', { page: (page - 1) * pageSize + 1, page2: Math.min(page * pageSize, total), total })}
      </p>
    </nav>
  );
}
