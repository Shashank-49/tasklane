import { cn } from '#/lib/cn'
import type { ReactNode } from 'react'

export interface TabItem {
  value: string
  label: string
  /** Small count shown next to the label. */
  badge?: ReactNode
}

interface TabsProps {
  items: Array<TabItem>
  value: string
  onChange: (value: string) => void
  className?: string
}

export function Tabs({ items, value, onChange, className }: TabsProps) {
  return (
    <div
      className={cn('flex gap-1 border-b border-border', className)}
      role="tablist"
    >
      {items.map((item) => {
        const isActive = item.value === value
        return (
          <button
            key={item.value}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(item.value)}
            className={cn(
              '-mb-px inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors',
              isActive
                ? 'border-brand text-brand-content'
                : 'border-transparent text-content-muted hover:border-border-strong hover:text-content',
            )}
          >
            {item.label}
            {item.badge !== undefined && item.badge !== null && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[11px] font-semibold',
                  isActive
                    ? 'bg-brand-subtle text-brand-content'
                    : 'bg-surface-hover text-content-subtle',
                )}
              >
                {item.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
