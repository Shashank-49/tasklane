import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { KanbanSquare, Plus } from 'lucide-react'
import { useState } from 'react'
import { z } from 'zod'
import { PageHeader } from '#/components/layout/PageHeader'
import { KanbanBoard } from '#/components/tasks/KanbanBoard'
import { TaskForm } from '#/components/tasks/TaskForm'
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Modal,
  Select,
  Skeleton,
} from '#/components/ui'
import { useTaskMutations, useTasks } from '#/hooks/useTasks'
import { useAllUsers } from '#/hooks/useUsers'
import { STATUS_ORDER } from '#/lib/constants'

const searchSchema = z.object({
  assignee: z.string().optional(),
})

export const Route = createFileRoute('/_app/board')({
  validateSearch: searchSchema,
  component: BoardPage,
})

/** The board shows the whole active backlog at once, so it asks for one big page. */
const BOARD_LIMIT = 100

function BoardPage() {
  const { assignee } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const [isCreateOpen, setCreateOpen] = useState(false)

  const { data: users = [] } = useAllUsers()
  const { data, isLoading, isError, error, refetch } = useTasks({
    assignee,
    limit: BOARD_LIMIT,
    page: 1,
    sort_by: 'priority',
    sort_order: 'desc',
  })
  const { changeStatus, createTask } = useTaskMutations()

  return (
    <>
      <PageHeader
        title="Board"
        description="Drag a task between columns to change its status."
        action={
          <>
            <Select
              value={assignee ?? ''}
              onChange={(event) =>
                void navigate({
                  search: { assignee: event.target.value || undefined },
                  replace: true,
                })
              }
              placeholder="Everyone"
              options={[
                { value: 'me', label: 'Assigned to me' },
                { value: 'unassigned', label: 'Unassigned' },
                ...users.map((user) => ({
                  value: String(user.id),
                  label: user.name,
                })),
              ]}
              aria-label="Filter board by assignee"
              containerClassName="w-44 shrink-0"
            />
            <Button
              onClick={() => setCreateOpen(true)}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              New task
            </Button>
          </>
        }
      />

      {isError ? (
        <Card>
          <ErrorState error={error} onRetry={() => void refetch()} />
        </Card>
      ) : isLoading ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STATUS_ORDER.map((status) => (
            <div key={status} className="min-w-72 flex-1">
              <Skeleton className="mb-3 h-5 w-32" />
              <div className="space-y-2.5 rounded-card bg-surface-sunken p-2.5 ring-1 ring-border">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-28 w-full" />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : data && data.items.length > 0 ? (
        <>
          <KanbanBoard
            tasks={data.items}
            onStatusChange={(id, status) => changeStatus.mutate({ id, status })}
          />
          {data.meta.total > BOARD_LIMIT && (
            <p className="mt-1 text-xs text-content-subtle">
              Showing the first {BOARD_LIMIT} of {data.meta.total} tasks. Narrow
              by assignee to see the rest.
            </p>
          )}
        </>
      ) : (
        <Card>
          <EmptyState
            icon={KanbanSquare}
            title="Nothing on the board"
            description="Create a task and it will show up in the Pending column."
            action={
              <Button onClick={() => setCreateOpen(true)}>New task</Button>
            }
          />
        </Card>
      )}

      <Modal
        open={isCreateOpen}
        onClose={() => setCreateOpen(false)}
        title="New task"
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
