import { cva } from 'class-variance-authority'
import type { VariantProps } from 'class-variance-authority'
import { cn } from '#/lib/cn'
import type { HTMLAttributes, ReactNode } from 'react'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral:
          'bg-neutral-subtle text-neutral-content ring-1 ring-inset ring-neutral-border',
        brand:
          'bg-brand-subtle text-brand-content ring-1 ring-inset ring-brand-border',
        success:
          'bg-success-subtle text-success-content ring-1 ring-inset ring-success-border',
        warning:
          'bg-warning-subtle text-warning-content ring-1 ring-inset ring-warning-border',
        danger:
          'bg-danger-subtle text-danger-content ring-1 ring-inset ring-danger-border',
        info: 'bg-info-subtle text-info-content ring-1 ring-inset ring-info-border',
      },
      size: {
        sm: 'px-2 py-0.5 text-[11px]',
        md: 'px-2.5 py-1 text-xs',
      },
    },
    defaultVariants: { tone: 'neutral', size: 'md' },
  },
)

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  /** Small colour dot before the label. */
  dotClassName?: string
  children: ReactNode
}

export function Badge({
  className,
  tone,
  size,
  dotClassName,
  children,
  ...props
}: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone, size }), className)} {...props}>
      {dotClassName && (
        <span
          className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotClassName)}
          aria-hidden
        />
      )}
      {children}
    </span>
  )
}

export { badgeVariants }
