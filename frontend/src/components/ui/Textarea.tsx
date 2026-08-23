import { forwardRef, useId } from 'react'
import { cn } from '#/lib/cn'
import type { TextareaHTMLAttributes } from 'react'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  error?: string
  hint?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    { className, label, error, hint, id, required, rows = 4, ...props },
    ref,
  ) {
    const generatedId = useId()
    const textareaId = id ?? generatedId

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={textareaId}
            className="mb-1.5 block text-sm font-medium text-content"
          >
            {label}
            {required && <span className="ml-0.5 text-danger">*</span>}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          required={required}
          aria-invalid={error ? true : undefined}
          className={cn(
            'w-full resize-y rounded-lg bg-surface px-3 py-2 text-sm text-content shadow-card ring-1 ring-inset ring-border',
            'placeholder:text-content-subtle focus:ring-2 focus:ring-brand focus:outline-none',
            'disabled:cursor-not-allowed disabled:bg-surface-sunken',
            error && 'ring-danger focus:ring-danger',
            className,
          )}
          {...props}
        />
        {error ? (
          <p className="mt-1.5 text-xs text-danger-content">{error}</p>
        ) : hint ? (
          <p className="mt-1.5 text-xs text-content-subtle">{hint}</p>
        ) : null}
      </div>
    )
  },
)
