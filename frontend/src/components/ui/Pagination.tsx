import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '#/lib/cn'
import { PAGE_SIZE_OPTIONS } from '#/lib/constants'
import { Button } from './Button'
import { Select } from './Select'
import type { PageMeta } from '#/types/api'

interface PaginationProps {
  meta: PageMeta
  onPageChange: (page: number) => void
  onLimitChange?: (limit: number) => void
  className?: string
}

/**
 * Builds a compact page list with ellipses, e.g. 1 … 4 [5] 6 … 20.
 */
function pageWindow(current: number, total: number): Array<number | 'gap'> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1)

  const pages = new Set<number>([1, total, current])
  if (current - 1 > 1) pages.add(current - 1)
  if (current + 1 < total) pages.add(current + 1)
  if (current <= 3) pages.add(2).add(3).add(4)
  if (current >= total - 2)
    pages
      .add(total - 1)
      .add(total - 2)
      .add(total - 3)

  const sorted = [...pages]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b)

  const result: Array<number | 'gap'> = []
  let previous = 0
  for (const page of sorted) {
    if (previous && page - previous > 1) result.push('gap')
    result.push(page)
    previous = page
  }
  return result
}

export function Pagination({
  meta,
  onPageChange,
  onLimitChange,
  className,
}: PaginationProps) {
  const { page, limit, total, total_pages: totalPages } = meta
  const from = total === 0 ? 0 : (page - 1) * limit + 1
  const to = Math.min(page * limit, total)

  return (
    <div
      className={cn(
        'flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="flex items-center gap-3 text-xs text-content-muted">
        <span>
          {total === 0 ? 'No results' : `Showing ${from}–${to} of ${total}`}
        </span>
        {onLimitChange && (
          <div className="flex items-center gap-1.5">
            <span className="sr-only sm:not-sr-only">Per page</span>
            {/* Use the shared Select so this matches every other dropdown in
                the app — the hand-rolled one had no chevron. */}
            <Select
              containerClassName="w-18"
              selectSize="sm"
              value={limit}
              onChange={(event) => onLimitChange(Number(event.target.value))}
              options={PAGE_SIZE_OPTIONS.map((option) => ({
                value: option,
                label: String(option),
              }))}
              aria-label="Results per page"
            />
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <nav className="flex items-center gap-1" aria-label="Pagination">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onPageChange(page - 1)}
            disabled={!meta.has_prev}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Previous</span>
          </Button>

          <div className="flex items-center gap-1">
            {pageWindow(page, totalPages).map((entry, index) =>
              entry === 'gap' ? (
                <span
                  key={`gap-${index}`}
                  className="px-1 text-xs text-content-subtle"
                >
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  onClick={() => onPageChange(entry)}
                  aria-current={entry === page ? 'page' : undefined}
                  className={cn(
                    'h-8 min-w-8 rounded-md px-2 text-xs font-medium transition-colors',
                    entry === page
                      ? 'bg-brand text-white'
                      : 'text-content-muted hover:bg-surface-hover hover:text-content',
                  )}
                >
                  {entry}
                </button>
              ),
            )}
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => onPageChange(page + 1)}
            disabled={!meta.has_next}
            aria-label="Next page"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </nav>
      )}
    </div>
  )
}
