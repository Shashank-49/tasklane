import { cn } from '#/lib/cn'
import type { HTMLAttributes, ReactNode } from 'react'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-card bg-surface shadow-card ring-1 ring-border',
        className,
      )}
      {...props}
    />
  )
}

// Omit `title`: the HTML attribute is a string, but ours takes any node.
interface CardHeaderProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'title'
> {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
}

export function CardHeader({
  title,
  description,
  action,
  className,
  ...props
}: CardHeaderProps) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-4 border-b border-border px-5 py-4',
        className,
      )}
      {...props}
    >
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-content">{title}</h2>
        {description && (
          <p className="mt-0.5 text-xs text-content-muted">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function CardBody({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />
}

export function CardFooter({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'border-t border-border bg-surface-sunken px-5 py-3',
        className,
      )}
      {...props}
    />
  )
}
