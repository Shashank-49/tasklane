import {
  Outlet,
  createFileRoute,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router'
import { useEffect } from 'react'
import { AppShell } from '#/components/layout/AppShell'
import { Spinner } from '#/components/ui'
import { useAuth } from '#/hooks/useAuth'

export const Route = createFileRoute('/_app')({
  component: AuthenticatedLayout,
})

/**
 * Guards every page inside it. The check runs in a component rather than
 * `beforeLoad` because the session is restored asynchronously from a stored
 * token on first load.
 */
function AuthenticatedLayout() {
  const { isAuthenticated, isLoading } = useAuth()
  const navigate = useNavigate()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })

  useEffect(() => {
    if (isLoading || isAuthenticated) return
    // Bail once the redirect is already in flight. Without this the effect
    // fires a second time with pathname '/login' and replaces the URL, wiping
    // the `redirect` param that would send the user back where they started.
    if (pathname.startsWith('/login')) return
    void navigate({
      to: '/login',
      search: { redirect: pathname },
      replace: true,
    })
  }, [isAuthenticated, isLoading, navigate, pathname])

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <Spinner size="lg" label="Restoring your session" />
      </div>
    )
  }

  if (!isAuthenticated) return null // redirect in flight

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}
