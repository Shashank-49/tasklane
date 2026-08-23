import { Link } from '@tanstack/react-router'
import { cn } from '#/lib/cn'
import { Skeleton } from '#/components/ui'
import type { LucideIcon } from 'lucide-react'

const TONES = {
  neutral: 'bg-neutral-subtle text-neutral-content',
  brand: 'bg-brand-subtle text-brand-content',
  info: 'bg-info-subtle text-info-content',
  success: 'bg-success-subtle text-success-content',
  warning: 'bg-warning-subtle text-warning-content',
  danger: 'bg-danger-subtle text-danger-content',
} as const

export interface StatCardProps {
  label: string
  value: number | string
  icon: LucideIcon
  tone?: keyof typeof TONES
  hint?: string
  /** Makes the whole card a link — used to jump to a pre-filtered task list. */
  to?: string
  search?: Record<string, unknown>
  isLoading?: boolean
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'neutral',
  hint,
  to,
  search,
  isLoading,
}: StatCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-content-muted">{label}</span>
        <span className={cn('rounded-lg p-1.5', TONES[tone])}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
      </div>
      {isLoading ? (
        <Skeleton className="mt-3 h-8 w-16" />
      ) : (
        <p className="mt-2 text-2xl font-semibold tracking-tight text-content tabular-nums">
          {value}
        </p>
      )}
      {hint && !isLoading && (
        <p className="mt-1 text-xs text-content-subtle">{hint}</p>
      )}
    </>
  )

  const className = cn(
    'rounded-card bg-surface p-4 shadow-card ring-1 ring-border transition-shadow',
    to && 'hover:shadow-raised focus-visible:shadow-raised',
  )

  if (to && !isLoading) {
    return (
      <Link to={to} search={search} className={cn(className, 'block')}>
        {content}
      </Link>
    )
  }

  return <div className={className}>{content}</div>
}
