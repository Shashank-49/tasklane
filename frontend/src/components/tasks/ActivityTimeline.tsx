import { History } from 'lucide-react'
import { Avatar, EmptyState, SkeletonText } from '#/components/ui'
import { formatDateTime, formatRelative } from '#/lib/format'
import { describeActivity } from '#/lib/activity'
import type { Activity } from '#/types/api'

interface ActivityTimelineProps {
  items: Array<Activity>
  isLoading?: boolean
}

/** Full audit history for one task, newest first. */
export function ActivityTimeline({ items, isLoading }: ActivityTimelineProps) {
  if (isLoading) return <SkeletonText lines={6} />

  if (items.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No history yet"
        description="Changes to this task will be recorded here."
      />
    )
  }

  return (
    <ol className="relative space-y-5 pl-6">
      {/* The connecting line down the timeline. */}
      <span
        className="absolute top-2 bottom-2 left-[11px] w-px bg-border"
        aria-hidden
      />

      {items.map((entry) => (
        <li key={entry.id} className="relative">
          <span className="absolute top-0.5 -left-6 flex h-6 w-6 items-center justify-center rounded-full bg-surface ring-1 ring-border">
            <Avatar
              name={entry.user?.name ?? 'System'}
              src={entry.user?.avatar_url}
              size="xs"
            />
          </span>
          <p className="text-sm text-content-muted">
            <span className="font-medium text-content">
              {entry.user?.name ?? 'Someone'}
            </span>{' '}
            {describeActivity(entry)}
          </p>
          <p
            className="mt-0.5 text-[11px] text-content-subtle"
            title={formatDateTime(entry.created_at)}
          >
            {formatRelative(entry.created_at)}
          </p>
        </li>
      ))}
    </ol>
  )
}
