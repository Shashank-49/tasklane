import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { cn } from '#/lib/cn'
import { Skeleton } from './Skeleton'
import type { ReactNode } from 'react'

/**
 * A column-config driven table. Callers describe their columns once and get
 * sorting, loading skeletons, empty state and responsive scrolling for free —
 * used by both the task list and the team list.
 */
export interface Column<T> {
  /** Stable key; also the backend sort field when `sortable` is set. */
  key: string
  header: ReactNode
  /** Cell renderer. */
  render: (row: T) => ReactNode
  sortable?: boolean
  /** Extra classes for both the header cell and body cells. */
  className?: string
  headerClassName?: string
  /** Hide below the given breakpoint to keep narrow screens readable. */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl'
  align?: 'left' | 'right' | 'center'
}

export interface SortState {
  field: string
  order: 'asc' | 'desc'
}

interface TableProps<T> {
  columns: Array<Column<T>>
  rows: Array<T>
  rowKey: (row: T) => string | number
  onRowClick?: (row: T) => void
  sort?: SortState
  onSortChange?: (field: string) => void
  isLoading?: boolean
  skeletonRows?: number
  /** Rendered in place of the table body when there are no rows. */
  emptyState?: ReactNode
  className?: string
}

const HIDE_BELOW = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
} as const

const ALIGN = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
} as const

export function Table<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  sort,
  onSortChange,
  isLoading,
  skeletonRows = 8,
  emptyState,
  className,
}: TableProps<T>) {
  if (!isLoading && rows.length === 0 && emptyState) {
    return <>{emptyState}</>
  }

  return (
    <div className={cn('scrollbar-thin w-full overflow-x-auto', className)}>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-sunken">
            {columns.map((column) => {
              const isSorted = sort?.field === column.key
              const SortIcon = !isSorted
                ? ChevronsUpDown
                : sort.order === 'asc'
                  ? ArrowUp
                  : ArrowDown

              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    isSorted
                      ? sort.order === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : undefined
                  }
                  className={cn(
                    'px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-content-muted',
                    ALIGN[column.align ?? 'left'],
                    column.hideBelow && HIDE_BELOW[column.hideBelow],
                    column.headerClassName,
                  )}
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => onSortChange(column.key)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded transition-colors hover:text-content',
                        isSorted && 'text-content',
                      )}
                    >
                      {column.header}
                      <SortIcon className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>

        <tbody>
          {isLoading
            ? Array.from({ length: skeletonRows }).map((_, rowIndex) => (
                <tr
                  key={`skeleton-${rowIndex}`}
                  className="border-b border-border"
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        'px-4 py-3',
                        column.hideBelow && HIDE_BELOW[column.hideBelow],
                      )}
                    >
                      <Skeleton className="h-4 w-full max-w-32" />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (event) => {
                          if (event.key === 'Enter') onRowClick(row)
                        }
                      : undefined
                  }
                  tabIndex={onRowClick ? 0 : undefined}
                  className={cn(
                    'border-b border-border last:border-0',
                    onRowClick &&
                      'cursor-pointer transition-colors hover:bg-surface-hover focus-visible:bg-surface-hover',
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        'px-4 py-3 text-content',
                        ALIGN[column.align ?? 'left'],
                        column.hideBelow && HIDE_BELOW[column.hideBelow],
                        column.className,
                      )}
                    >
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  )
}
