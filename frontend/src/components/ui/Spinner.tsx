import { Loader2 } from 'lucide-react'
import { cn } from '#/lib/cn'

const SIZES = { sm: 'h-4 w-4', md: 'h-6 w-6', lg: 'h-8 w-8' } as const

export function Spinner({
  size = 'md',
  className,
  label = 'Loading',
}: {
  size?: keyof typeof SIZES
  className?: string
  label?: string
}) {
  return (
    <Loader2
      role="status"
      aria-label={label}
      className={cn('animate-spin text-content-subtle', SIZES[size], className)}
    />
  )
}
