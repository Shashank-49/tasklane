import {
  differenceInCalendarDays,
  format,
  formatDistanceToNowStrict,
  isValid,
  parseISO,
} from 'date-fns'

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  const date = typeof value === 'string' ? parseISO(value) : value
  return isValid(date) ? date : null
}

/** "12 Mar 2026" */
export function formatDate(value: string | Date | null | undefined) {
  const date = toDate(value)
  return date ? format(date, 'd MMM yyyy') : '—'
}

/** "12 Mar 2026, 17:00" */
export function formatDateTime(value: string | Date | null | undefined) {
  const date = toDate(value)
  return date ? format(date, 'd MMM yyyy, HH:mm') : '—'
}

/** "3 days ago" */
export function formatRelative(value: string | Date | null | undefined) {
  const date = toDate(value)
  return date ? `${formatDistanceToNowStrict(date)} ago` : '—'
}

/** Value for an <input type="date">. */
export function toDateInputValue(value: string | Date | null | undefined) {
  const date = toDate(value)
  return date ? format(date, 'yyyy-MM-dd') : ''
}

/** Turn a date input back into the ISO string the API expects (due at 17:00). */
export function fromDateInputValue(value: string): string | null {
  if (!value) return null
  const date = new Date(`${value}T17:00:00`)
  return isValid(date) ? date.toISOString() : null
}

export interface DueDateInfo {
  label: string
  /** Past due and not completed. */
  isOverdue: boolean
  isDueToday: boolean
  isDueSoon: boolean
}

/**
 * Human phrasing for a due date, plus the flags the UI uses to colour it.
 * `isCompleted` is passed in because a finished task is never "overdue".
 */
export function describeDueDate(
  value: string | null | undefined,
  isCompleted = false,
): DueDateInfo {
  const date = toDate(value)
  if (!date) {
    return {
      label: 'No due date',
      isOverdue: false,
      isDueToday: false,
      isDueSoon: false,
    }
  }

  const days = differenceInCalendarDays(date, new Date())
  const isOverdue = days < 0 && !isCompleted
  const isDueToday = days === 0
  const isDueSoon = days > 0 && days <= 3

  let label = formatDate(date)
  if (isOverdue) label = `${Math.abs(days)}d overdue`
  else if (isDueToday) label = 'Due today'
  else if (days === 1) label = 'Due tomorrow'

  return { label, isOverdue, isDueToday, isDueSoon }
}

/** "AM" from "Aditi Menon" */
export function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

export function pluralise(
  count: number,
  singular: string,
  plural = `${singular}s`,
) {
  return `${count} ${count === 1 ? singular : plural}`
}

export function truncate(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text
}
