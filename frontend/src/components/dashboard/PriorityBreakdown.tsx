import { Link } from '@tanstack/react-router'
import { cn } from '#/lib/cn'
import { PRIORITY_META, PRIORITY_ORDER } from '#/lib/constants'
import type { PriorityCounts } from '#/types/api'

const BAR_COLOURS = {
  urgent: 'bg-danger',
  high: 'bg-warning',
  medium: 'bg-info',
  low: 'bg-content-subtle',
} as const

export function PriorityBreakdown({ counts }: { counts: PriorityCounts }) {
  const total = PRIORITY_ORDER.reduce(
    (sum, priority) => sum + counts[priority],
    0,
  )

  if (total === 0) {
    return <p className="px-5 py-6 text-sm text-content-muted">No tasks yet.</p>
  }

  return (
    <div className="space-y-3 p-5">
      {PRIORITY_ORDER.map((priority) => {
        const count = counts[priority]
        const percentage = total ? Math.round((count / total) * 100) : 0

        return (
          <Link
            key={priority}
            to="/tasks"
            search={{ priority: [priority], page: 1 }}
            className="block rounded-md px-1 py-0.5 transition-colors hover:bg-surface-hover"
          >
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-content">
                {PRIORITY_META[priority].label}
              </span>
              <span className="text-content-muted tabular-nums">
                {count}{' '}
                <span className="text-content-subtle">({percentage}%)</span>
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  BAR_COLOURS[priority],
                )}
                style={{ width: `${percentage}%` }}
              />
            </div>
          </Link>
        )
      })}
    </div>
  )
}
