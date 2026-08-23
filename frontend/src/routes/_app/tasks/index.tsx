import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ListTodo, Plus, SearchX } from 'lucide-react'
import { z } from 'zod'
import { PageHeader } from '#/components/layout/PageHeader'
import { TaskCard } from '#/components/tasks/TaskCard'
import { TaskForm } from '#/components/tasks/TaskForm'
import { TaskFilterBar } from '#/components/tasks/TaskFilterBar'
import type { TaskFilterValues } from '#/components/tasks/TaskFilterBar'
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Modal,
  Pagination,
  PriorityBadge,
  StatusBadge,
  Table,
} from '#/components/ui'
import type { Column } from '#/components/ui'
import { useTaskMutations, useTasks } from '#/hooks/useTasks'
import { cn } from '#/lib/cn'
import { describeDueDate, formatDate } from '#/lib/format'
import type { Task } from '#/types/api'

/**
 * Filters live in the URL. That makes a filtered view shareable and the back
 * button correct, and it maps one-to-one onto the backend query string.
 */
const searchSchema = z.object({
  search: z.string().optional(),
  status: z
    .array(z.enum(['pending', 'in_progress', 'completed', 'blocked']))
    .optional(),
  priority: z.array(z.enum(['low', 'medium', 'high', 'urgent'])).optional(),
  assignee: z.string().optional(),
  overdue: z.boolean().optional(),
  sort_by: z
    .enum([
      'created_at',
      'updated_at',
      'due_date',
      'priority',
      'title',
      'status',
    ])
    .default('created_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
})

export const Route = createFileRoute('/_app/tasks/')({
  validateSearch: searchSchema,
  component: TaskListPage,
})

function TaskListPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const [isCreateOpen, setCreateOpen] = useState(false)

  // The search params ARE the API query — no client-side filtering anywhere.
  const { data, isLoading, isFetching, isError, error, refetch } =
    useTasks(search)
  const { createTask } = useTaskMutations()

  const updateSearch = (patch: Record<string, unknown>) => {
    void navigate({
      search: (previous) => ({ ...previous, ...patch }),
      replace: true,
    })
  }

  const filterValues: TaskFilterValues = {
    search: search.search,
    status: search.status?.[0],
    priority: search.priority?.[0],
    assignee: search.assignee,
    overdue: search.overdue,
  }

  const onFilterChange = (values: TaskFilterValues) => {
    updateSearch({
      search: values.search,
      status: values.status ? [values.status] : undefined,
      priority: values.priority ? [values.priority] : undefined,
      assignee: values.assignee,
      overdue: values.overdue,
      page: 1, // any filter change resets to the first page
    })
  }

  const onSortChange = (field: string) => {
    const isSameField = search.sort_by === field
    updateSearch({
      sort_by: field,
      sort_order: isSameField && search.sort_order === 'desc' ? 'asc' : 'desc',
      page: 1,
    })
  }

  const columns: Array<Column<Task>> = [
    {
      key: 'title',
      header: 'Task',
      sortable: true,
      className: 'max-w-sm',
      render: (task) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-content">{task.title}</p>
          {task.description && (
            <p className="mt-0.5 truncate text-xs text-content-subtle">
              {task.description}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'assignee',
      header: 'Assignee',
      hideBelow: 'md',
      render: (task) =>
        task.assignee ? (
          <div className="flex items-center gap-2">
            <Avatar
              name={task.assignee.name}
              src={task.assignee.avatar_url}
              size="xs"
            />
            <span className="truncate text-sm text-content-muted">
              {task.assignee.name}
            </span>
          </div>
        ) : (
          <span className="text-sm text-content-subtle italic">Unassigned</span>
        ),
    },
    {
      key: 'priority',
      header: 'Priority',
      sortable: true,
      render: (task) => <PriorityBadge priority={task.priority} size="sm" />,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (task) => <StatusBadge status={task.status} size="sm" />,
    },
    {
      key: 'due_date',
      header: 'Due',
      sortable: true,
      hideBelow: 'sm',
      render: (task) => {
        const due = describeDueDate(task.due_date, task.status === 'completed')
        return (
          <span
            className={cn(
              'text-sm whitespace-nowrap',
              due.isOverdue
                ? 'font-medium text-danger-content'
                : due.isDueToday
                  ? 'font-medium text-warning-content'
                  : 'text-content-muted',
            )}
          >
            {task.due_date ? due.label : '—'}
          </span>
        )
      },
    },
    {
      key: 'created_at',
      header: 'Created',
      sortable: true,
      hideBelow: 'xl',
      render: (task) => (
        <span className="text-sm whitespace-nowrap text-content-muted">
          {formatDate(task.created_at)}
        </span>
      ),
    },
    {
      key: 'updated_at',
      header: 'Updated',
      sortable: true,
      hideBelow: 'xl',
      render: (task) => (
        <span className="text-sm whitespace-nowrap text-content-muted">
          {formatDate(task.updated_at)}
        </span>
      ),
    },
  ]

  const hasFilters = Boolean(
    search.search ||
    search.status ||
    search.priority ||
    search.assignee ||
    search.overdue,
  )

  return (
    <>
      <PageHeader
        title="Tasks"
        description={
          data
            ? `${data.meta.total} task${data.meta.total === 1 ? '' : 's'}`
            : 'Loading…'
        }
        action={
          <Button
            onClick={() => setCreateOpen(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            New task
          </Button>
        }
      />

      <Card
        className={cn(
          'overflow-hidden',
          isFetching && !isLoading && 'opacity-70',
        )}
      >
        <TaskFilterBar values={filterValues} onChange={onFilterChange} />

        {isError ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : (
          <>
            {/* Table on desktop */}
            <div className="hidden md:block">
              <Table
                columns={columns}
                rows={data?.items ?? []}
                rowKey={(task) => task.id}
                isLoading={isLoading}
                sort={{ field: search.sort_by, order: search.sort_order }}
                onSortChange={onSortChange}
                onRowClick={(task) =>
                  void navigate({
                    to: '/tasks/$taskId',
                    params: { taskId: String(task.id) },
                  })
                }
                emptyState={
                  hasFilters ? (
                    <EmptyState
                      icon={SearchX}
                      title="No tasks match these filters"
                      description="Try widening your search or clearing the filters."
                      action={
                        <Button
                          variant="secondary"
                          onClick={() =>
                            updateSearch({
                              search: undefined,
                              status: undefined,
                              priority: undefined,
                              assignee: undefined,
                              overdue: undefined,
                              page: 1,
                            })
                          }
                        >
                          Clear filters
                        </Button>
                      }
                    />
                  ) : (
                    <EmptyState
                      icon={ListTodo}
                      title="No tasks yet"
                      description="Create the first task to get the team moving."
                      action={
                        <Button onClick={() => setCreateOpen(true)}>
                          New task
                        </Button>
                      }
                    />
                  )
                }
              />
            </div>

            {/* Cards on mobile — a wide table is unusable on a phone. */}
            <div className="space-y-2.5 p-3 md:hidden">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-28 animate-pulse rounded-lg bg-surface-hover"
                  />
                ))
              ) : data?.items.length ? (
                data.items.map((task) => <TaskCard key={task.id} task={task} />)
              ) : (
                <EmptyState
                  icon={hasFilters ? SearchX : ListTodo}
                  title={hasFilters ? 'No matching tasks' : 'No tasks yet'}
                  description={
                    hasFilters
                      ? 'Try clearing some filters.'
                      : 'Create the first task.'
                  }
                />
              )}
            </div>

            {data && data.meta.total > 0 && (
              <Pagination
                meta={data.meta}
                onPageChange={(page) => updateSearch({ page })}
                onLimitChange={(limit) => updateSearch({ limit, page: 1 })}
              />
            )}
          </>
        )}
      </Card>

      <Modal
        open={isCreateOpen}
        onClose={() => setCreateOpen(false)}
        title="New task"
        description="Add a task and assign it to someone on the team."
        size="lg"
      >
        <TaskForm
          onCancel={() => setCreateOpen(false)}
          isSubmitting={createTask.isPending}
          error={createTask.error}
          onSubmit={(payload) =>
            createTask.mutate(payload, {
              onSuccess: () => setCreateOpen(false),
            })
          }
        />
      </Modal>
    </>
  )
}
