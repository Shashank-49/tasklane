import { api } from './apiClient'
import type { Page, User, UserRole } from '#/types/api'

export interface UserPayload {
  name: string
  email: string
  password?: string
  role?: UserRole
  job_title?: string | null
  avatar_url?: string | null
  is_active?: boolean
}

export interface UserQuery {
  search?: string
  role?: UserRole
  is_active?: boolean
  page?: number
  limit?: number
}

export const userService = {
  list: (query: UserQuery = {}) =>
    api.get<Page<User>>('/users', query as Record<string, never>),
  get: (id: number) => api.get<User>(`/users/${id}`),
  create: (payload: UserPayload) => api.post<User>('/users', payload),
  update: (id: number, payload: Partial<UserPayload>) =>
    api.put<User>(`/users/${id}`, payload),
  remove: (id: number) => api.delete<void>(`/users/${id}`),
}
