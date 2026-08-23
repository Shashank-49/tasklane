import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '#/lib/queryKeys'
import { userService } from '#/services/users'
import type { UserPayload, UserQuery } from '#/services/users'
import { useToast } from '#/components/ui'

export function useUsers(query: UserQuery = {}) {
  return useQuery({
    queryKey: queryKeys.users.list(query),
    queryFn: () => userService.list(query),
    placeholderData: (previous) => previous,
  })
}

/**
 * Every user, for assignee pickers. Cached longer than the paged list because
 * team membership changes rarely.
 */
export function useAllUsers() {
  return useQuery({
    queryKey: queryKeys.users.list({ limit: 100 }),
    queryFn: () => userService.list({ limit: 100, is_active: true }),
    staleTime: 5 * 60_000,
    select: (page) => page.items,
  })
}

export function useUserMutations() {
  const queryClient = useQueryClient()
  const toast = useToast()

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.users.all })
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
  }

  const createUser = useMutation({
    mutationFn: (payload: UserPayload) => userService.create(payload),
    onSuccess: (user) => {
      invalidate()
      toast.success('Team member added', user.name)
    },
    onError: (error: Error) =>
      toast.error('Could not add team member', error.message),
  })

  const updateUser = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number
      payload: Partial<UserPayload>
    }) => userService.update(id, payload),
    onSuccess: () => {
      invalidate()
      toast.success('Team member updated')
    },
    onError: (error: Error) =>
      toast.error('Could not update team member', error.message),
  })

  const deleteUser = useMutation({
    mutationFn: (id: number) => userService.remove(id),
    onSuccess: () => {
      invalidate()
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all })
      toast.success('Team member removed')
    },
    onError: (error: Error) =>
      toast.error('Could not remove team member', error.message),
  })

  return { createUser, updateUser, deleteUser }
}
