import { useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  MessageSquare,
  Pencil,
  Trash2,
  UserCircle2,
} from 'lucide-react'
import { PageHeader } from '#/components/layout/PageHeader'
import { TaskForm } from '#/components/tasks/TaskForm'
import { CommentList } from '#/components/tasks/CommentList'
import { ActivityTimeline } from '#/components/tasks/ActivityTimeline'
import {
  Avatar,
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  ErrorState,
  Modal,
  PriorityBadge,
  Select,
  Skeleton,
  StatusBadge,
  Tabs,
  useToast,
} from '#/components/ui'
import {
  useTask,
  useTaskActivity,
  useTaskComments,
  useTaskMutations,
} from '#/hooks/useTasks'
import { useAuth } from '#/hooks/useAuth'
import { commentService } from '#/services/tasks'
import { STATUS_OPTIONS } from '#/lib/constants'
import { cn } from '#/lib/cn'
import {
  describeDueDate,
  formatDate,
  formatDateTime,
  formatRelative,
} from '#/lib/format'
import type { TaskStatus } from '#/types/api'

export const Route = createFileRoute('/_app/tasks/$taskId')({
  component: TaskDetailPage,
})

function TaskDetailPage() {
  const { taskId } = Route.useParams()
  const id = Number(taskId)
  const navigate = useNavigate()
  const toast = useToast()
  const { user, can } = useAuth()

  const [isEditOpen, setEditOpen] = useState(false)
  const [isDeleteOpen, setDeleteOpen] = useState(false)
  const [tab, setTab] = useState('comments')

  const { data: task, isLoading, isError, error, refetch } = useTask(id)
  const comments = useTaskComments(id)
  const activity = useTaskActivity(id)
  const { updateTask, changeStatus, deleteTask, addComment } =
    useTaskMutations()

  const backLink = (
    <Link
      to="/tasks"
      search={{ page: 1 }}
      className="inline-flex items-center gap-1.5 text-xs font-medium text-content-muted transition-colors hover:text-content"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      Back to tasks
    </Link>
  )

  if (isError) {
    return (
      <>
        <PageHeader title="Task" breadcrumb={backLink} />
        <Card>
          <ErrorState error={error} onRetry={() => void refetch()} />
        </Card>
      </>
    )
  }

  if (isLoading || !task) {
    return (
      <>
        <PageHeader title="Loading task…" breadcrumb={backLink} />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardBody className="space-y-3">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-4/6" />
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-4">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-9 w-full" />
              ))}
            </CardBody>
          </Card>
        </div>
      </>
    )
  }

  const due = describeDueDate(task.due_date, task.status === 'completed')
  const canDelete = can('delete:any-task') || user?.id === task.creator?.id

  return (
    <>
      <PageHeader
        title={task.title}
        breadcrumb={backLink}
        action={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditOpen(true)}
              leftIcon={<Pencil className="h-4 w-4" />}
            >
              Edit
            </Button>
            {canDelete && (
              <Button
                variant="ghost"
                onClick={() => setDeleteOpen(true)}
                leftIcon={<Trash2 className="h-4 w-4" />}
                className="text-danger-content hover:bg-danger-subtle"
              >
                Delete
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Main column */}
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader
              title="Description"
              action={
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={task.status} />
                  <PriorityBadge priority={task.priority} />
                </div>
              }
            />
            <CardBody>
              {task.description ? (
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-content-muted">
                  {task.description}
                </p>
              ) : (
                <p className="text-sm text-content-subtle italic">
                  No description was added for this task.
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <Tabs
              className="px-2"
              value={tab}
              onChange={setTab}
              items={[
                {
                  value: 'comments',
                  label: 'Comments',
                  badge: comments.data?.meta.total ?? 0,
                },
                {
                  value: 'activity',
                  label: 'Activity',
                  badge: activity.data?.meta.total ?? 0,
                },
              ]}
            />
            <CardBody>
              {tab === 'comments' ? (
                <CommentList
                  comments={comments.data?.items ?? []}
                  isLoading={comments.isLoading}
                  isPosting={addComment.isPending}
                  onAdd={(comment) => addComment.mutate({ id, comment })}
                  onDelete={async (commentId) => {
                    try {
                      await commentService.remove(commentId)
                      await comments.refetch()
                      await activity.refetch()
                      toast.success('Comment deleted')
                    } catch (caught) {
                      toast.error(
                        'Could not delete comment',
                        caught instanceof Error ? caught.message : undefined,
                      )
                    }
                  }}
                />
              ) : (
                <ActivityTimeline
                  items={activity.data?.items ?? []}
                  isLoading={activity.isLoading}
                />
              )}
            </CardBody>
          </Card>
        </div>

        {/* Details sidebar */}
        <Card className="h-fit">
          <CardHeader title="Details" />
          <CardBody className="space-y-5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-content-muted">
                Status
              </label>
              <Select
                value={task.status}
                options={STATUS_OPTIONS}
                aria-label="Change status"
                disabled={changeStatus.isPending}
                onChange={(event) =>
                  changeStatus.mutate({
                    id,
                    status: event.target.value as TaskStatus,
                  })
                }
              />
            </div>

            <DetailRow icon={UserCircle2} label="Assignee">
              {task.assignee ? (
                <div className="flex items-center gap-2">
                  <Avatar
                    name={task.assignee.name}
                    src={task.assignee.avatar_url}
                    size="xs"
                  />
                  <span className="text-sm text-content">
                    {task.assignee.name}
                  </span>
                </div>
              ) : (
                <span className="text-sm text-content-subtle italic">
                  Unassigned
                </span>
              )}
            </DetailRow>

            <DetailRow icon={CalendarDays} label="Due date">
              <span
                className={cn(
                  'text-sm',
                  due.isOverdue
                    ? 'font-medium text-danger-content'
                    : due.isDueToday
                      ? 'font-medium text-warning-content'
                      : 'text-content',
                )}
              >
                {/* `due.label` is the plain date unless it says something extra
                    ("2d overdue", "Due today"), so only append it when it differs. */}
                {task.due_date
                  ? due.label === formatDate(task.due_date)
                    ? due.label
                    : `${formatDate(task.due_date)} · ${due.label}`
                  : 'No due date'}
              </span>
            </DetailRow>

            <DetailRow icon={UserCircle2} label="Created by">
              <span className="text-sm text-content">
                {task.creator?.name ?? 'Unknown'}
              </span>
            </DetailRow>

            <DetailRow icon={Clock} label="Created">
              <span
                className="text-sm text-content"
                title={formatDateTime(task.created_at)}
              >
                {formatRelative(task.created_at)}
              </span>
            </DetailRow>

            <DetailRow icon={Clock} label="Last updated">
              <span
                className="text-sm text-content"
                title={formatDateTime(task.updated_at)}
              >
                {formatRelative(task.updated_at)}
              </span>
            </DetailRow>

            {task.completed_at && (
              <DetailRow icon={Clock} label="Completed">
                <span className="text-sm text-success-content">
                  {formatDateTime(task.completed_at)}
                </span>
              </DetailRow>
            )}

            <DetailRow icon={MessageSquare} label="Comments">
              <span className="text-sm text-content">{task.comment_count}</span>
            </DetailRow>
          </CardBody>
        </Card>
      </div>

      <Modal
        open={isEditOpen}
        onClose={() => setEditOpen(false)}
        title="Edit task"
        size="lg"
      >
        <TaskForm
          task={task}
          onCancel={() => setEditOpen(false)}
          isSubmitting={updateTask.isPending}
          error={updateTask.error}
          onSubmit={(payload) =>
            updateTask.mutate(
              { id, payload },
              { onSuccess: () => setEditOpen(false) },
            )
          }
        />
      </Modal>

      <ConfirmDialog
        open={isDeleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() =>
          deleteTask.mutate(id, {
            onSuccess: () => {
              setDeleteOpen(false)
              void navigate({ to: '/tasks', search: { page: 1 } })
            },
          })
        }
        title="Delete this task?"
        message={`"${task.title}" and all of its comments and history will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete task"
        isLoading={deleteTask.isPending}
      />
    </>
  )
}

function DetailRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Clock
  label: string
  children: React.ReactNode
}) {
  return (
    <div>
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-content-muted">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {label}
      </p>
      {children}
    </div>
  )
}
