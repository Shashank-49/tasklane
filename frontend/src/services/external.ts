import { api } from './apiClient'
import type { ExternalUsersResponse, User, UserRole } from '#/types/api'

export interface ImportPayload {
  name: string
  email: string
  avatar_url?: string | null
  job_title?: string | null
  role?: UserRole
}

export interface ImportResult {
  user: User
  generated_password: string
}

/** The third-party directory integration, proxied through our backend. */
export const externalService = {
  listCandidates: (count = 8, refresh = false) =>
    api.get<ExternalUsersResponse>('/external/users', { count, refresh }),

  import: (payload: ImportPayload) =>
    api.post<ImportResult>('/external/users/import', payload),
}
