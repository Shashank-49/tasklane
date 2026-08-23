import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Info, TriangleAlert, X, XCircle } from 'lucide-react'
import { cn } from '#/lib/cn'
import type { ReactNode } from 'react'

type ToastTone = 'success' | 'error' | 'info' | 'warning'

interface Toast {
  id: number
  tone: ToastTone
  title: string
  description?: string
}

interface ToastContextValue {
  toast: (toast: Omit<Toast, 'id'>) => void
  success: (title: string, description?: string) => void
  error: (title: string, description?: string) => void
  info: (title: string, description?: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

const TONE_STYLES: Record<ToastTone, { icon: typeof Info; className: string }> =
  {
    success: { icon: CheckCircle2, className: 'text-success-content' },
    error: { icon: XCircle, className: 'text-danger-content' },
    warning: { icon: TriangleAlert, className: 'text-warning-content' },
    info: { icon: Info, className: 'text-info-content' },
  }

const AUTO_DISMISS_MS = 4500

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Array<Toast>>([])
  // Portals have no server equivalent; wait for mount so the markup matches.
  const [isMounted, setIsMounted] = useState(false)
  useEffect(() => setIsMounted(true), [])

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((entry) => entry.id !== id))
  }, [])

  const toast = useCallback(
    (input: Omit<Toast, 'id'>) => {
      const id = Date.now() + Math.random()
      setToasts((current) => [...current, { ...input, id }])
      window.setTimeout(() => dismiss(id), AUTO_DISMISS_MS)
    },
    [dismiss],
  )

  const value = useMemo<ToastContextValue>(
    () => ({
      toast,
      success: (title, description) =>
        toast({ tone: 'success', title, description }),
      error: (title, description) =>
        toast({ tone: 'error', title, description }),
      info: (title, description) => toast({ tone: 'info', title, description }),
    }),
    [toast],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      {isMounted &&
        createPortal(
          <div
            className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:right-0 sm:items-end"
            role="region"
            aria-live="polite"
          >
            {toasts.map((entry) => {
              const { icon: Icon, className } = TONE_STYLES[entry.tone]
              return (
                <div
                  key={entry.id}
                  className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg bg-surface-raised px-4 py-3 shadow-overlay ring-1 ring-border"
                >
                  <Icon
                    className={cn('mt-0.5 h-4.5 w-4.5 shrink-0', className)}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-content">
                      {entry.title}
                    </p>
                    {entry.description && (
                      <p className="mt-0.5 text-xs text-content-muted">
                        {entry.description}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => dismiss(entry.id)}
                    aria-label="Dismiss"
                    className="shrink-0 rounded p-0.5 text-content-subtle transition-colors hover:text-content"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside a ToastProvider')
  return context
}
