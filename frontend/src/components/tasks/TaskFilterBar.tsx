import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { Button, Input, Select } from '#/components/ui'
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from '#/lib/constants'
import { useDebounce } from '#/hooks/useDebounce'
import { useAllUsers } from '#/hooks/useUsers'
import type { TaskPriority, TaskStatus } from '#/types/api'

export interface TaskFilterValues {
  search?: string
  status?: TaskStatus
  priority?: TaskPriority
  assignee?: string
  overdue?: boolean
}

interface TaskFilterBarProps {
  values: TaskFilterValues
  onChange: (values: TaskFilterValues) => void
}

/**
 * Filter controls. Every change is pushed up into the URL search params, which
 * are what the API request is built from — nothing is filtered client-side.
 */
export function TaskFilterBar({ values, onChange }: TaskFilterBarProps) {
  const { data: users = [] } = useAllUsers()
  const [searchText, setSearchText] = useState(values.search ?? '')
  const debouncedSearch = useDebounce(searchText, 300)

  // The callback and current values change on every render, so keep them in a
  // ref: this effect must run when the *debounced text* settles, nothing else.
  const latest = useRef({ values, onChange })
  latest.current = { values, onChange }

  useEffect(() => {
    const next = debouncedSearch.trim() || undefined
    const { values: current, onChange: emit } = latest.current
    if (next !== current.search) emit({ ...current, search: next })
  }, [debouncedSearch])

  // Keep the box in step when filters are cleared or restored from the URL.
  useEffect(() => {
    setSearchText(values.search ?? '')
  }, [values.search])

  const hasFilters = Boolean(
    values.search ||
    values.status ||
    values.priority ||
    values.assignee ||
    values.overdue,
  )

  return (
    <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
      <Input
        containerClassName="lg:max-w-xs lg:flex-1"
        value={searchText}
        onChange={(event) => setSearchText(event.target.value)}
        placeholder="Search tasks…"
        aria-label="Search tasks"
        leftIcon={<Search className="h-4 w-4" />}
        rightSlot={
          searchText ? (
            <button
              type="button"
              onClick={() => setSearchText('')}
              aria-label="Clear search"
              className="rounded p-1 text-content-subtle transition-colors hover:text-content"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-1 lg:justify-end">
        <Select
          value={values.status ?? ''}
          onChange={(event) =>
            onChange({
              ...values,
              status: (event.target.value || undefined) as TaskStatus,
            })
          }
          placeholder="All statuses"
          options={STATUS_OPTIONS}
          aria-label="Filter by status"
          containerClassName="lg:w-36 lg:shrink-0"
        />
        <Select
          value={values.priority ?? ''}
          onChange={(event) =>
            onChange({
              ...values,
              priority: (event.target.value || undefined) as TaskPriority,
            })
          }
          placeholder="All priorities"
          options={PRIORITY_OPTIONS}
          aria-label="Filter by priority"
          containerClassName="lg:w-36 lg:shrink-0"
        />
        <Select
          value={values.assignee ?? ''}
          onChange={(event) =>
            onChange({ ...values, assignee: event.target.value || undefined })
          }
          placeholder="Anyone"
          options={[
            { value: 'me', label: 'Assigned to me' },
            { value: 'unassigned', label: 'Unassigned' },
            ...users.map((user) => ({
              value: String(user.id),
              label: user.name,
            })),
          ]}
          aria-label="Filter by assignee"
          containerClassName="lg:w-44 lg:shrink-0"
        />

        <Button
          type="button"
          variant={values.overdue ? 'danger' : 'secondary'}
          onClick={() =>
            onChange({ ...values, overdue: values.overdue ? undefined : true })
          }
          aria-pressed={Boolean(values.overdue)}
        >
          Overdue
        </Button>

        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              onChange({
                search: undefined,
                status: undefined,
                priority: undefined,
                assignee: undefined,
                overdue: undefined,
              })
            }
            leftIcon={<X className="h-3.5 w-3.5" />}
          >
            Clear
          </Button>
        )}
      </div>
    </div>
  )
}
