import { forwardRef, useId } from 'react'
import { cn } from '#/lib/cn'
import type { InputHTMLAttributes, ReactNode } from 'react'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  hint?: string
  leftIcon?: ReactNode
  rightSlot?: ReactNode
  /** Classes for the outer wrapper — use this for layout and width. */
  containerClassName?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    className,
    containerClassName,
    label,
    error,
    hint,
    leftIcon,
    rightSlot,
    id,
    required,
    ...props
  },
  ref,
) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const describedBy = error
    ? `${inputId}-error`
    : hint
      ? `${inputId}-hint`
      : undefined

  return (
    <div className={cn('w-full min-w-0', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-sm font-medium text-content"
        >
          {label}
          {required && <span className="ml-0.5 text-danger">*</span>}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-content-subtle">
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-9.5 w-full rounded-lg bg-surface px-3 text-sm text-content shadow-card ring-1 ring-inset ring-border transition-shadow',
            'placeholder:text-content-subtle',
            'focus:ring-2 focus:ring-brand focus:outline-none',
            'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-content-subtle',
            leftIcon && 'pl-9',
            rightSlot && 'pr-9',
            error && 'ring-danger focus:ring-danger',
            className,
          )}
          {...props}
        />
        {rightSlot && (
          <span className="absolute inset-y-0 right-0 flex items-center pr-2">
            {rightSlot}
          </span>
        )}
      </div>
      {error ? (
        <p
          id={`${inputId}-error`}
          className="mt-1.5 text-xs text-danger-content"
        >
          {error}
        </p>
      ) : hint ? (
        <p
          id={`${inputId}-hint`}
          className="mt-1.5 text-xs text-content-subtle"
        >
          {hint}
        </p>
      ) : null}
    </div>
  )
})
