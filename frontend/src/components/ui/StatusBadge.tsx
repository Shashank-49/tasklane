import { cn } from '#/lib/cn'
import { STATUS_META } from '#/lib/constants'
import type { TaskStatus } from '#/types/api'

interface StatusBadgeProps {
  status: TaskStatus
  size?: 'sm' | 'md'
  className?: string
}

/** Reads its styling from STATUS_META, so status colours are defined once. */
export function StatusBadge({
  status,
  size = 'md',
  className,
}: StatusBadgeProps) {
  const meta = STATUS_META[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        meta.className,
        className,
      )}
    >
      <span
        className={cn('h-1.5 w-1.5 shrink-0 rounded-full', meta.dotClassName)}
        aria-hidden
      />
      {meta.label}
    </span>
  )
}
