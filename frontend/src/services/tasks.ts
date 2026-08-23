import { api } from './apiClient'
import type {
  Activity,
  Comment,
  Page,
  Task,
  TaskPriority,
  TaskQuery,
  TaskStatus,
} from '#/types/api'

export interface TaskPayload {
  title: string
  description?: string | null
  status?: TaskStatus
  priority?: TaskPriority
  assigned_to?: number | null
  due_date?: string | null
}

export const taskService = {
  /** Filtering, sorting and pagination all happen server-side. */
  list: (query: TaskQuery = {}, signal?: AbortSignal) =>
    api.get<Page<Task>>('/tasks', query as Record<string, never>, signal),

  get: (id: number) => api.get<Task>(`/tasks/${id}`),

  create: (payload: TaskPayload) => api.post<Task>('/tasks', payload),

  update: (id: number, payload: Partial<TaskPayload>) =>
    api.put<Task>(`/tasks/${id}`, payload),

  changeStatus: (id: number, status: TaskStatus) =>
    api.patch<Task>(`/tasks/${id}/status`, { status }),

  remove: (id: number) => api.delete<void>(`/tasks/${id}`),

  comments: (id: number, page = 1, limit = 50) =>
    api.get<Page<Comment>>(`/tasks/${id}/comments`, { page, limit }),

  addComment: (id: number, comment: string) =>
    api.post<Comment>(`/tasks/${id}/comments`, { comment }),

  activity: (id: number, page = 1, limit = 50) =>
    api.get<Page<Activity>>(`/tasks/${id}/activity`, { page, limit }),
}

export const commentService = {
  remove: (id: number) => api.delete<void>(`/comments/${id}`),
}
