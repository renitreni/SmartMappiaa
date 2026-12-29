'use strict';

const PAGE_SIZE = 10;

// The page asked for, kept inside what exists: a page past the end (a stale
// link, or records removed since) shows the last page instead of nothing.
function paging(page, total) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(Math.max(Math.trunc(Number(page)) || 1, 1), totalPages);
  return {
    pagination: { page: current, pageSize: PAGE_SIZE, total, totalPages },
    limit: PAGE_SIZE,
    offset: (current - 1) * PAGE_SIZE,
  };
}

module.exports = { PAGE_SIZE, paging };
