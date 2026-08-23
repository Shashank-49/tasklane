import { useEffect, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { KeyRound, Mail } from 'lucide-react'
import { z } from 'zod'
import { Button, Card, Input } from '#/components/ui'
import { useAuth } from '#/hooks/useAuth'
import { ApiError } from '#/services/apiClient'

const searchSchema = z.object({
  redirect: z.string().optional(),
})

export const Route = createFileRoute('/login')({
  validateSearch: searchSchema,
  component: LoginPage,
})

const DEMO_ACCOUNTS = [
  { email: 'aditi@tasklane.dev', role: 'Admin' },
  { email: 'marcus@tasklane.dev', role: 'Manager' },
  { email: 'priya@tasklane.dev', role: 'Member' },
]

function LoginPage() {
  const { login, isAuthenticated, isLoading: isRestoring } = useAuth()
  const navigate = useNavigate()
  const { redirect } = Route.useSearch()

  const [email, setEmail] = useState('aditi@tasklane.dev')
  const [password, setPassword] = useState('Password123!')
  const [error, setError] = useState<ApiError | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Ignore a redirect that points back at the login page.
  const destination =
    redirect && !redirect.startsWith('/login') ? redirect : '/'

  useEffect(() => {
    if (isAuthenticated) void navigate({ to: destination, replace: true })
  }, [isAuthenticated, navigate, destination])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      await login(email, password)
      await navigate({ to: destination, replace: true })
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught : new ApiError('Login failed', 0),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isRestoring) {
    return <div className="min-h-screen bg-canvas" />
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-lg font-bold text-white">
            T
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-content">
            Sign in to Tasklane
          </h1>
          <p className="mt-1 text-sm text-content-muted">
            Internal task and team management
          </p>
        </div>

        <Card className="p-6">
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              leftIcon={<Mail className="h-4 w-4" />}
              error={error?.fieldError('email')}
            />
            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
              leftIcon={<KeyRound className="h-4 w-4" />}
              error={error?.fieldError('password')}
            />

            {error && error.fieldErrors.length === 0 && (
              <div
                role="alert"
                className="rounded-lg bg-danger-subtle px-3 py-2.5 text-sm text-danger-content ring-1 ring-inset ring-danger-border"
              >
                {error.message}
              </div>
            )}

            <Button type="submit" fullWidth isLoading={isSubmitting} size="lg">
              Sign in
            </Button>
          </form>
        </Card>

        <div className="mt-5 rounded-lg bg-surface-sunken p-4 ring-1 ring-border">
          <p className="mb-2 text-xs font-medium text-content-muted">
            Demo accounts — password{' '}
            <code className="text-content">Password123!</code>
          </p>
          <div className="space-y-1">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => {
                  setEmail(account.email)
                  setPassword('Password123!')
                }}
                className="flex w-full items-center justify-between rounded px-1.5 py-1 text-xs transition-colors hover:bg-surface-hover"
              >
                <span className="font-mono text-content">{account.email}</span>
                <span className="text-content-subtle">{account.role}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
