import { forwardRef, useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '#/lib/cn'
import type { SelectHTMLAttributes } from 'react'

export interface SelectOption<T extends string | number = string> {
  value: T
  label: string
  disabled?: boolean
}

export interface SelectProps extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'size'
> {
  label?: string
  error?: string
  hint?: string
  options: Array<SelectOption<string | number>>
  /** Shown as the first, empty option — e.g. "All statuses". */
  placeholder?: string
  selectSize?: 'sm' | 'md'
  /**
   * Classes for the outer wrapper — use this for layout and width.
   * `className` styles the <select> itself, which is `w-full` inside the
   * wrapper, so a width there does not change how much room the component
   * claims in a flex row (it will still stretch and squash its siblings).
   */
  containerClassName?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    {
      className,
      containerClassName,
      label,
      error,
      hint,
      options,
      placeholder,
      id,
      required,
      selectSize = 'md',
      ...props
    },
    ref,
  ) {
    const generatedId = useId()
    const selectId = id ?? generatedId

    return (
      <div className={cn('w-full min-w-0', containerClassName)}>
        {label && (
          <label
            htmlFor={selectId}
            className="mb-1.5 block text-sm font-medium text-content"
          >
            {label}
            {required && <span className="ml-0.5 text-danger">*</span>}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            required={required}
            aria-invalid={error ? true : undefined}
            className={cn(
              'w-full appearance-none rounded-lg bg-surface pr-9 pl-3 text-sm text-content shadow-card ring-1 ring-inset ring-border',
              'focus:ring-2 focus:ring-brand focus:outline-none',
              'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-content-subtle',
              selectSize === 'sm' ? 'h-8' : 'h-9.5',
              error && 'ring-danger focus:ring-danger',
              className,
            )}
            {...props}
          >
            {placeholder !== undefined && (
              <option value="">{placeholder}</option>
            )}
            {options.map((option) => (
              <option
                key={option.value}
                value={option.value}
                disabled={option.disabled}
              >
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-content-subtle"
            aria-hidden
          />
        </div>
        {error ? (
          <p className="mt-1.5 text-xs text-danger-content">{error}</p>
        ) : hint ? (
          <p className="mt-1.5 text-xs text-content-subtle">{hint}</p>
        ) : null}
      </div>
    )
  },
)
