import { RefreshCw, TriangleAlert } from 'lucide-react'
import { cn } from '#/lib/cn'
import { ApiError } from '#/services/apiClient'
import { Button } from './Button'

interface ErrorStateProps {
  error: unknown
  onRetry?: () => void
  title?: string
  className?: string
}

/** Turns an unknown thrown value into something a user can act on. */
export function ErrorState({
  error,
  onRetry,
  title,
  className,
}: ErrorStateProps) {
  const apiError = error instanceof ApiError ? error : null
  const message =
    apiError?.message ??
    (error instanceof Error
      ? error.message
      : 'Something went wrong. Please try again.')

  const heading =
    title ??
    (apiError?.isNetworkError
      ? 'Cannot reach the server'
      : 'Something went wrong')

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center px-6 py-14 text-center',
        className,
      )}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger-subtle">
        <TriangleAlert className="h-6 w-6 text-danger-content" aria-hidden />
      </div>
      <h3 className="text-sm font-semibold text-content">{heading}</h3>
      <p className="mt-1.5 max-w-md text-sm text-content-muted">{message}</p>
      {apiError?.requestId && (
        <p className="mt-2 font-mono text-[11px] text-content-subtle">
          Request ID: {apiError.requestId}
        </p>
      )}
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          className="mt-5"
          onClick={onRetry}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Try again
        </Button>
      )}
    </div>
  )
}
