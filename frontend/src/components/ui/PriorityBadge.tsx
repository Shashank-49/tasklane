import { ArrowDown, ArrowUp, Minus, TriangleAlert } from 'lucide-react'
import { cn } from '#/lib/cn'
import { PRIORITY_META } from '#/lib/constants'
import type { TaskPriority } from '#/types/api'

const ICONS = {
  low: ArrowDown,
  medium: Minus,
  high: ArrowUp,
  urgent: TriangleAlert,
} as const

interface PriorityBadgeProps {
  priority: TaskPriority
  size?: 'sm' | 'md'
  withIcon?: boolean
  className?: string
}

export function PriorityBadge({
  priority,
  size = 'md',
  withIcon = true,
  className,
}: PriorityBadgeProps) {
  const meta = PRIORITY_META[priority]
  const Icon = ICONS[priority]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full font-medium whitespace-nowrap',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        meta.className,
        className,
      )}
    >
      {withIcon ? (
        <Icon
          className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'}
          aria-hidden
        />
      ) : (
        <span
          className={cn('h-1.5 w-1.5 rounded-full', meta.dotClassName)}
          aria-hidden
        />
      )}
      {meta.label}
    </span>
  )
}
