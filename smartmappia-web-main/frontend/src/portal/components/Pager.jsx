// Page buttons under a long list. Hidden when everything fits on one page.
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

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
    <nav aria-label="Pages" className="flex flex-col items-center gap-2">
      <div className="flex items-center gap-2">
        {button('First page', 1, ChevronsLeft)}
        {button('Previous page', page - 1, ChevronLeft)}
        <span aria-live="polite" className="px-2 text-sm font-bold text-brand-dark tabular-nums whitespace-nowrap">
          Page {page} of {totalPages}
        </span>
        {button('Next page', page + 1, ChevronRight)}
        {button('Last page', totalPages, ChevronsRight)}
      </div>
      <p className="text-xs text-brand-grey tabular-nums">
        {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total}
      </p>
    </nav>
  );
}
