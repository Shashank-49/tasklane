import { api } from './apiClient'
import type { Dashboard } from '#/types/api'

export const dashboardService = {
  get: () => api.get<Dashboard>('/dashboard'),
}
