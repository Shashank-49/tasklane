import { cn } from '#/lib/cn'
import { initials } from '#/lib/format'

const SIZES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-12 w-12 text-base',
} as const

interface AvatarProps {
  name: string
  src?: string | null
  size?: keyof typeof SIZES
  className?: string
}

export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-subtle font-semibold text-brand-content ring-1 ring-border',
        SIZES[size],
        className,
      )}
      title={name}
    >
      {src ? (
        <img
          src={src}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        initials(name)
      )}
    </span>
  )
}

interface AvatarGroupProps {
  people: Array<{ id: number; name: string; avatar_url?: string | null }>
  max?: number
  size?: keyof typeof SIZES
}

export function AvatarGroup({
  people,
  max = 4,
  size = 'sm',
}: AvatarGroupProps) {
  const shown = people.slice(0, max)
  const overflow = people.length - shown.length

  return (
    <div className="flex -space-x-2">
      {shown.map((person) => (
        <Avatar
          key={person.id}
          name={person.name}
          src={person.avatar_url}
          size={size}
          className="ring-2 ring-surface"
        />
      ))}
      {overflow > 0 && (
        <span
          className={cn(
            'inline-flex items-center justify-center rounded-full bg-surface-hover font-medium text-content-muted ring-2 ring-surface',
            SIZES[size],
          )}
        >
          +{overflow}
        </span>
      )}
    </div>
  )
}
