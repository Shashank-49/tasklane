import { forwardRef } from 'react'
import { cn } from '#/lib/cn'
import { Button } from './Button'
import type { ButtonProps } from './Button'

export interface IconButtonProps extends Omit<
  ButtonProps,
  'leftIcon' | 'rightIcon'
> {
  /** Required: an icon-only control needs an accessible name. */
  label: string
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    { label, className, size = 'icon', variant = 'ghost', ...props },
    ref,
  ) {
    return (
      <Button
        ref={ref}
        aria-label={label}
        title={label}
        size={size}
        variant={variant}
        className={cn('shrink-0', className)}
        {...props}
      />
    )
  },
)
