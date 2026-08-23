import type { TaskPriority, TaskStatus, UserRole } from '#/types/api'

/**
 * The single source of truth for how statuses, priorities and roles look and
 * read. The table, cards, kanban board, badges, filters and detail page all
 * read from here, so adding a status is a one-line change.
 */

export interface StatusMeta {
  value: TaskStatus
  label: string
  /** Badge styling. */
  className: string
  /** Small colour dot, used in selects and kanban headers. */
  dotClassName: string
  /** Kanban column accent. */
  accentClassName: string
}

export const STATUS_META: Record<TaskStatus, StatusMeta> = {
  pending: {
    value: 'pending',
    label: 'Pending',
    className:
      'bg-neutral-subtle text-neutral-content ring-1 ring-inset ring-neutral-border',
    dotClassName: 'bg-content-subtle',
    accentClassName: 'bg-content-subtle',
  },
  in_progress: {
    value: 'in_progress',
    label: 'In Progress',
    className:
      'bg-info-subtle text-info-content ring-1 ring-inset ring-info-border',
    dotClassName: 'bg-info',
    accentClassName: 'bg-info',
  },
  completed: {
    value: 'completed',
    label: 'Completed',
    className:
      'bg-success-subtle text-success-content ring-1 ring-inset ring-success-border',
    dotClassName: 'bg-success',
    accentClassName: 'bg-success',
  },
  blocked: {
    value: 'blocked',
    label: 'Blocked',
    className:
      'bg-danger-subtle text-danger-content ring-1 ring-inset ring-danger-border',
    dotClassName: 'bg-danger',
    accentClassName: 'bg-danger',
  },
}

export const STATUS_ORDER: Array<TaskStatus> = [
  'pending',
  'in_progress',
  'blocked',
  'completed',
]

export interface PriorityMeta {
  value: TaskPriority
  label: string
  className: string
  dotClassName: string
  /** Higher means more urgent; used for client-side ordering hints. */
  weight: number
}

export const PRIORITY_META: Record<TaskPriority, PriorityMeta> = {
  low: {
    value: 'low',
    label: 'Low',
    className:
      'bg-neutral-subtle text-neutral-content ring-1 ring-inset ring-neutral-border',
    dotClassName: 'bg-content-subtle',
    weight: 1,
  },
  medium: {
    value: 'medium',
    label: 'Medium',
    className:
      'bg-info-subtle text-info-content ring-1 ring-inset ring-info-border',
    dotClassName: 'bg-info',
    weight: 2,
  },
  high: {
    value: 'high',
    label: 'High',
    className:
      'bg-warning-subtle text-warning-content ring-1 ring-inset ring-warning-border',
    dotClassName: 'bg-warning',
    weight: 3,
  },
  urgent: {
    value: 'urgent',
    label: 'Urgent',
    className:
      'bg-danger-subtle text-danger-content ring-1 ring-inset ring-danger-border',
    dotClassName: 'bg-danger',
    weight: 4,
  },
}

export const PRIORITY_ORDER: Array<TaskPriority> = [
  'urgent',
  'high',
  'medium',
  'low',
]

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  manager: 'Manager',
  member: 'Member',
}

export const ROLE_META: Record<UserRole, { label: string; className: string }> =
  {
    admin: {
      label: 'Admin',
      className:
        'bg-brand-subtle text-brand-content ring-1 ring-inset ring-brand-border',
    },
    manager: {
      label: 'Manager',
      className:
        'bg-info-subtle text-info-content ring-1 ring-inset ring-info-border',
    },
    member: {
      label: 'Member',
      className:
        'bg-neutral-subtle text-neutral-content ring-1 ring-inset ring-neutral-border',
    },
  }

/** Options ready for <Select>. */
export const STATUS_OPTIONS = STATUS_ORDER.map((value) => ({
  value,
  label: STATUS_META[value].label,
}))

export const PRIORITY_OPTIONS = PRIORITY_ORDER.map((value) => ({
  value,
  label: PRIORITY_META[value].label,
}))

export const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as Array<UserRole>).map(
  (value) => ({
    value,
    label: ROLE_LABELS[value],
  }),
)

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100]

export const AUTH_TOKEN_KEY = 'tasklane.token'
export const THEME_KEY = 'tasklane.theme'
export const SIDEBAR_KEY = 'tasklane.sidebar-collapsed'
