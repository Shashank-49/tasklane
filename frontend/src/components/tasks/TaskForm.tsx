import { useState } from 'react'
import { Button, Input, Select, Textarea } from '#/components/ui'
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from '#/lib/constants'
import { fromDateInputValue, toDateInputValue } from '#/lib/format'
import { useAllUsers } from '#/hooks/useUsers'
import { ApiError } from '#/services/apiClient'
import type { TaskPayload } from '#/services/tasks'
import type { Task, TaskPriority, TaskStatus } from '#/types/api'

interface TaskFormProps {
  /** Provided when editing; omitted when creating. */
  task?: Task
  onSubmit: (payload: TaskPayload) => void
  onCancel: () => void
  isSubmitting?: boolean
  error?: unknown
}

/** One form for both create and edit, so the two can never drift apart. */
export function TaskForm({
  task,
  onSubmit,
  onCancel,
  isSubmitting,
  error,
}: TaskFormProps) {
  const { data: users = [] } = useAllUsers()
  const apiError = error instanceof ApiError ? error : null

  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'pending')
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? 'medium',
  )
  const [assignedTo, setAssignedTo] = useState(
    task?.assignee?.id ? String(task.assignee.id) : '',
  )
  const [dueDate, setDueDate] = useState(toDateInputValue(task?.due_date))
  const [titleError, setTitleError] = useState<string>()

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!title.trim()) {
      setTitleError('Give the task a title')
      return
    }
    setTitleError(undefined)
    onSubmit({
      title: title.trim(),
      description: description.trim() || null,
      status,
      priority,
      assigned_to: assignedTo ? Number(assignedTo) : null,
      due_date: fromDateInputValue(dueDate),
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <Input
        label="Title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="What needs doing?"
        required
        autoFocus
        maxLength={200}
        error={titleError ?? apiError?.fieldError('title')}
      />

      <Textarea
        label="Description"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder="Add context, acceptance criteria, links…"
        rows={4}
        error={apiError?.fieldError('description')}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          label="Status"
          value={status}
          onChange={(event) => setStatus(event.target.value as TaskStatus)}
          options={STATUS_OPTIONS}
        />
        <Select
          label="Priority"
          value={priority}
          onChange={(event) => setPriority(event.target.value as TaskPriority)}
          options={PRIORITY_OPTIONS}
        />
        <Select
          label="Assignee"
          value={assignedTo}
          onChange={(event) => setAssignedTo(event.target.value)}
          placeholder="Unassigned"
          options={users.map((user) => ({ value: user.id, label: user.name }))}
          error={apiError?.fieldError('assigned_to')}
        />
        <Input
          label="Due date"
          type="date"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
          error={apiError?.fieldError('due_date')}
        />
      </div>

      {apiError && apiError.fieldErrors.length === 0 && (
        <div
          role="alert"
          className="rounded-lg bg-danger-subtle px-3 py-2.5 text-sm text-danger-content ring-1 ring-inset ring-danger-border"
        >
          {apiError.message}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {task ? 'Save changes' : 'Create task'}
        </Button>
      </div>
    </form>
  )
}
