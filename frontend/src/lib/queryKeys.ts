import type { TaskQuery } from '#/types/api'
import type { UserQuery } from '#/services/users'

/**
 * Central query-key factory. Keeping every key in one place is what makes
 * cache invalidation after a mutation predictable — a mutation invalidates
 * `queryKeys.tasks.all` and every filtered list refetches.
 */
export const queryKeys = {
  auth: {
    me: ['auth', 'me'] as const,
  },
  tasks: {
    all: ['tasks'] as const,
    lists: () => [...queryKeys.tasks.all, 'list'] as const,
    // The full filter object is part of the key, so changing any filter is a
    // new cache entry and triggers a fresh backend request.
    list: (query: TaskQuery) => [...queryKeys.tasks.lists(), query] as const,
    details: () => [...queryKeys.tasks.all, 'detail'] as const,
    detail: (id: number) => [...queryKeys.tasks.details(), id] as const,
    comments: (id: number) =>
      [...queryKeys.tasks.detail(id), 'comments'] as const,
    activity: (id: number) =>
      [...queryKeys.tasks.detail(id), 'activity'] as const,
  },
  users: {
    all: ['users'] as const,
    list: (query: UserQuery) =>
      [...queryKeys.users.all, 'list', query] as const,
    detail: (id: number) => [...queryKeys.users.all, 'detail', id] as const,
  },
  dashboard: {
    all: ['dashboard'] as const,
  },
  external: {
    users: (count: number) => ['external', 'users', count] as const,
  },
}
