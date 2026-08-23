import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { getToken, setUnauthorizedHandler } from '#/services/apiClient'
import { authService } from '#/services/auth'
import type { User, UserRole } from '#/types/api'
import type { ReactNode } from 'react'

interface AuthContextValue {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<User>
  logout: () => void
  /** Coarse permission check, mirrored by the backend's RBAC. */
  can: (action: Permission) => boolean
  hasRole: (...roles: Array<UserRole>) => boolean
}

export type Permission =
  'manage:users' | 'delete:users' | 'import:users' | 'delete:any-task'

const PERMISSIONS: Record<UserRole, Array<Permission>> = {
  admin: ['manage:users', 'delete:users', 'import:users', 'delete:any-task'],
  manager: ['manage:users', 'import:users', 'delete:any-task'],
  member: [],
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Restore the session from a stored token on first load.
  useEffect(() => {
    let cancelled = false
    async function restore() {
      if (!getToken()) {
        setIsLoading(false)
        return
      }
      try {
        const me = await authService.me()
        if (!cancelled) setUser(me)
      } catch {
        authService.logout() // token expired or revoked
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void restore()
    return () => {
      cancelled = true
    }
  }, [])

  const logout = useCallback(() => {
    authService.logout()
    setUser(null)
  }, [])

  // Any 401 from anywhere in the app drops us back to a logged-out state.
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null))
    return () => setUnauthorizedHandler(null)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const result = await authService.login(email, password)
    setUser(result.user)
    return result.user
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      login,
      logout,
      can: (action) => (user ? PERMISSIONS[user.role].includes(action) : false),
      hasRole: (...roles) => (user ? roles.includes(user.role) : false),
    }),
    [user, isLoading, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside an AuthProvider')
  return context
}
