import { createFileRoute, Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  ClipboardList,
  Timer,
  UserCircle2,
} from 'lucide-react'
import { PageHeader } from '#/components/layout/PageHeader'
import { StatCard } from '#/components/dashboard/StatCard'
import { PriorityBreakdown } from '#/components/dashboard/PriorityBreakdown'
import { ActivityFeed } from '#/components/dashboard/ActivityFeed'
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  StatusBadge,
} from '#/components/ui'
import { useDashboard } from '#/hooks/useDashboard'
import { useAuth } from '#/hooks/useAuth'
import { describeDueDate, pluralise } from '#/lib/format'
import { cn } from '#/lib/cn'

export const Route = createFileRoute('/_app/')({
  component: DashboardPage,
})

function DashboardPage() {
  const { user } = useAuth()
  const { data, isLoading, isError, error, refetch } = useDashboard()

  if (isError) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <Card>
          <ErrorState error={error} onRetry={() => void refetch()} />
        </Card>
      </>
    )
  }

  const firstName = user?.name.split(' ')[0] ?? 'there'

  return (
    <>
      <PageHeader
        title={`Good to see you, ${firstName}`}
        description="A quick overview of what the team is working on."
      />

      {/* Team-wide numbers. Each card links through to the matching filter. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard
          label="Total Tasks"
          value={data?.total_tasks ?? 0}
          icon={ClipboardList}
          tone="brand"
          to="/tasks"
          search={{ page: 1 }}
          isLoading={isLoading}
        />
        <StatCard
          label="Pending"
          value={data?.by_status.pending ?? 0}
          icon={CircleDashed}
          tone="neutral"
          to="/tasks"
          search={{ status: ['pending'], page: 1 }}
          isLoading={isLoading}
        />
        <StatCard
          label="In Progress"
          value={data?.by_status.in_progress ?? 0}
          icon={Timer}
          tone="info"
          to="/tasks"
          search={{ status: ['in_progress'], page: 1 }}
          isLoading={isLoading}
        />
        <StatCard
          label="Completed"
          value={data?.by_status.completed ?? 0}
          icon={CheckCircle2}
          tone="success"
          hint={data ? `${data.completion_rate}% of all tasks` : undefined}
          to="/tasks"
          search={{ status: ['completed'], page: 1 }}
          isLoading={isLoading}
        />
        <StatCard
          label="Overdue"
          value={data?.overdue ?? 0}
          icon={AlertTriangle}
          tone="danger"
          hint={data?.due_today ? `${data.due_today} due today` : undefined}
          to="/tasks"
          search={{ overdue: true, page: 1 }}
          isLoading={isLoading}
        />
        <StatCard
          label="Assigned to me"
          value={data?.my_work.total ?? 0}
          icon={UserCircle2}
          tone="warning"
          hint={
            data?.my_work.overdue
              ? `${data.my_work.overdue} overdue`
              : data?.my_work.total
                ? `${data.my_work.by_status.in_progress} in progress`
                : undefined
          }
          to="/tasks"
          search={{ assignee: 'me', page: 1 }}
          isLoading={isLoading}
        />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Recent tasks */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Recently created"
            description="The newest tasks across the team"
            action={
              <Link
                to="/tasks"
                search={{ page: 1 }}
                className="text-xs font-medium text-brand-content hover:underline"
              >
                View all
              </Link>
            }
          />
          {isLoading ? (
            <div className="divide-y divide-border">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="flex items-center gap-3 px-5 py-3">
                  <div className="h-4 flex-1 animate-pulse rounded bg-surface-hover" />
                  <div className="h-5 w-20 animate-pulse rounded-full bg-surface-hover" />
                </div>
              ))}
            </div>
          ) : data && data.recent_tasks.length > 0 ? (
            <ul className="divide-y divide-border">
              {data.recent_tasks.map((task) => {
                const due = describeDueDate(
                  task.due_date,
                  task.status === 'completed',
                )
                return (
                  <li key={task.id}>
                    <Link
                      to="/tasks/$taskId"
                      params={{ taskId: String(task.id) }}
                      className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-hover"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-content">
                          {task.title}
                        </p>
                        <p className="mt-0.5 flex items-center gap-2 text-xs text-content-subtle">
                          <span>{task.assignee?.name ?? 'Unassigned'}</span>
                          <span aria-hidden>·</span>
                          <span
                            className={cn(
                              due.isOverdue && 'text-danger-content',
                            )}
                          >
                            {due.label}
                          </span>
                        </p>
                      </div>
                      <StatusBadge status={task.status} size="sm" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState
              icon={ClipboardList}
              title="No tasks yet"
              description="Create the first task to get the team moving."
            />
          )}
        </Card>

        {/* Priority breakdown */}
        <Card>
          <CardHeader
            title="By priority"
            description={data ? pluralise(data.total_tasks, 'task') : undefined}
          />
          {isLoading ? (
            <div className="space-y-4 p-5">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="h-6 animate-pulse rounded bg-surface-hover"
                />
              ))}
            </div>
          ) : (
            data && <PriorityBreakdown counts={data.by_priority} />
          )}
        </Card>
      </div>

      {/* Activity */}
      <Card className="mt-5">
        <CardHeader
          title="Recent activity"
          description="Latest changes across all tasks"
        />
        {isLoading ? (
          <div className="space-y-4 p-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-8 animate-pulse rounded bg-surface-hover"
              />
            ))}
          </div>
        ) : (
          data && <ActivityFeed items={data.recent_activity} />
        )}
      </Card>
    </>
  )
}
