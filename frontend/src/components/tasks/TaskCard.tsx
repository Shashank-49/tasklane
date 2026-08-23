import { Link } from '@tanstack/react-router'
import { CalendarDays, MessageSquare } from 'lucide-react'
import { cn } from '#/lib/cn'
import { Avatar, PriorityBadge, StatusBadge } from '#/components/ui'
import { describeDueDate, truncate } from '#/lib/format'
import type { Task } from '#/types/api'

interface TaskCardProps {
  task: Task
  /** Kanban cards already sit in a status column, so the badge is redundant there. */
  showStatus?: boolean
  className?: string
  /** Rendered instead of a Link — used by the draggable kanban wrapper. */
  asStatic?: boolean
}

function CardBody({ task, showStatus }: { task: Task; showStatus: boolean }) {
  const due = describeDueDate(task.due_date, task.status === 'completed')

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm leading-snug font-medium text-content">
          {truncate(task.title, 80)}
        </p>
      </div>

      {task.description && (
        <p className="mt-1.5 text-xs leading-relaxed text-content-muted">
          {truncate(task.description, 100)}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <PriorityBadge priority={task.priority} size="sm" />
        {showStatus && <StatusBadge status={task.status} size="sm" />}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          {task.assignee ? (
            <>
              <Avatar
                name={task.assignee.name}
                src={task.assignee.avatar_url}
                size="xs"
              />
              <span className="truncate text-xs text-content-muted">
                {task.assignee.name}
              </span>
            </>
          ) : (
            <span className="text-xs text-content-subtle italic">
              Unassigned
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2.5 text-xs text-content-subtle">
          {task.comment_count > 0 && (
            <span
              className="flex items-center gap-1"
              title={`${task.comment_count} comments`}
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden />
              {task.comment_count}
            </span>
          )}
          {task.due_date && (
            <span
              className={cn(
                'flex items-center gap-1',
                due.isOverdue && 'font-medium text-danger-content',
                due.isDueToday && 'font-medium text-warning-content',
              )}
            >
              <CalendarDays className="h-3.5 w-3.5" aria-hidden />
              {due.label}
            </span>
          )}
        </div>
      </div>
    </>
  )
}

export function TaskCard({
  task,
  showStatus = true,
  className,
  asStatic,
}: TaskCardProps) {
  const classes = cn(
    'block rounded-lg bg-surface p-3.5 shadow-card ring-1 ring-border transition-shadow',
    !asStatic && 'hover:shadow-raised',
    className,
  )

  if (asStatic) {
    return (
      <div className={classes}>
        <CardBody task={task} showStatus={showStatus} />
      </div>
    )
  }

  return (
    <Link
      to="/tasks/$taskId"
      params={{ taskId: String(task.id) }}
      className={classes}
    >
      <CardBody task={task} showStatus={showStatus} />
    </Link>
  )
}
