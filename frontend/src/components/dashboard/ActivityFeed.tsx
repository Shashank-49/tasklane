import { Link } from '@tanstack/react-router'
import { Avatar } from '#/components/ui'
import { formatRelative, truncate } from '#/lib/format'
import { describeActivity } from '#/lib/activity'
import type { Activity } from '#/types/api'

export function ActivityFeed({ items }: { items: Array<Activity> }) {
  if (items.length === 0) {
    return (
      <p className="px-5 py-6 text-sm text-content-muted">No activity yet.</p>
    )
  }

  return (
    <ul className="divide-y divide-border">
      {items.map((entry) => (
        <li key={entry.id} className="flex gap-3 px-5 py-3">
          <Avatar
            name={entry.user?.name ?? 'System'}
            src={entry.user?.avatar_url}
            size="xs"
            className="mt-0.5"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-content-muted">
              <span className="font-medium text-content">
                {entry.user?.name ?? 'Someone'}
              </span>{' '}
              {describeActivity(entry)}
            </p>
            {entry.task_title && (
              <Link
                to="/tasks/$taskId"
                params={{ taskId: String(entry.task_id) }}
                className="mt-0.5 block truncate text-xs font-medium text-brand-content hover:underline"
              >
                {truncate(entry.task_title, 60)}
              </Link>
            )}
            <p className="mt-0.5 text-[11px] text-content-subtle">
              {formatRelative(entry.created_at)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}
