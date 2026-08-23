import { PRIORITY_META, STATUS_META } from './constants'
import { truncate } from './format'
import type { Activity, TaskPriority, TaskStatus } from '#/types/api'

const FIELD_LABELS: Record<string, string> = {
  title: 'the title',
  description: 'the description',
  due_date: 'the due date',
  priority: 'the priority',
  status: 'the status',
  assigned_to: 'the assignee',
}

function readableValue(field: string | null, value: string | null): string {
  if (!value) return 'nothing'
  // The audit log stores raw strings, so a value may not be a known enum member
  // (e.g. after a status is renamed). Fall back to the raw text rather than
  // rendering "undefined".
  if (field === 'status') {
    return value in STATUS_META ? STATUS_META[value as TaskStatus].label : value
  }
  if (field === 'priority') {
    return value in PRIORITY_META
      ? PRIORITY_META[value as TaskPriority].label
      : value
  }
  if (field === 'due_date') {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
  }
  return truncate(value, 40)
}

/**
 * Turns one audit row into a sentence. Kept out of the components so the
 * dashboard feed and the task-detail timeline read identically.
 */
export function describeActivity(entry: Activity): string {
  switch (entry.action) {
    case 'created':
      return 'created this task'
    case 'commented':
      return 'left a comment'
    case 'status_changed':
      return `moved the status from ${readableValue('status', entry.old_value)} to ${readableValue('status', entry.new_value)}`
    case 'assigned':
      return entry.old_value ? 'reassigned this task' : 'assigned this task'
    case 'deleted':
      return 'deleted this task'
    case 'updated':
    default: {
      const label = entry.field
        ? (FIELD_LABELS[entry.field] ?? entry.field)
        : 'this task'
      if (entry.field === 'description' || entry.field === 'title') {
        return `updated ${label}`
      }
      return `changed ${label} from ${readableValue(entry.field, entry.old_value)} to ${readableValue(entry.field, entry.new_value)}`
    }
  }
}
