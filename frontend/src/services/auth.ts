import { api, setToken } from './apiClient'
import type { AuthResponse, User } from '#/types/api'

export const authService = {
  async login(email: string, password: string) {
    const result = await api.post<AuthResponse>(
      '/auth/login',
      { email, password },
      { auth: false },
    )
    setToken(result.access_token)
    return result
  },

  me: () => api.get<User>('/auth/me'),

  logout: () => setToken(null),
}
