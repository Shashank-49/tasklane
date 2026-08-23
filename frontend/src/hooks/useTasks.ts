import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '#/lib/queryKeys'
import { taskService } from '#/services/tasks'
import type { TaskPayload } from '#/services/tasks'
import { useToast } from '#/components/ui'
import type { Page, Task, TaskQuery, TaskStatus } from '#/types/api'

/** Server-side filtered/sorted/paginated task list. */
export function useTasks(query: TaskQuery) {
  return useQuery({
    queryKey: queryKeys.tasks.list(query),
    queryFn: ({ signal }) => taskService.list(query, signal),
    // Keep the previous page visible while the next one loads, so the table
    // doesn't collapse to a skeleton on every filter change.
    placeholderData: (previous) => previous,
    staleTime: 10_000,
  })
}

export function useTask(id: number) {
  return useQuery({
    queryKey: queryKeys.tasks.detail(id),
    queryFn: () => taskService.get(id),
    enabled: Number.isFinite(id) && id > 0,
  })
}

export function useTaskComments(id: number) {
  return useQuery({
    queryKey: queryKeys.tasks.comments(id),
    queryFn: () => taskService.comments(id),
    enabled: Number.isFinite(id) && id > 0,
  })
}

export function useTaskActivity(id: number) {
  return useQuery({
    queryKey: queryKeys.tasks.activity(id),
    queryFn: () => taskService.activity(id),
    enabled: Number.isFinite(id) && id > 0,
  })
}

/**
 * Every task mutation, with the cache invalidation they share.
 * Anything that changes a task also changes the dashboard, so both are refreshed.
 */
export function useTaskMutations() {
  const queryClient = useQueryClient()
  const toast = useToast()

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all })
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
  }

  const createTask = useMutation({
    mutationFn: (payload: TaskPayload) => taskService.create(payload),
    onSuccess: (task) => {
      invalidateAll()
      toast.success('Task created', task.title)
    },
    onError: (error: Error) =>
      toast.error('Could not create task', error.message),
  })

  const updateTask = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number
      payload: Partial<TaskPayload>
    }) => taskService.update(id, payload),
    onSuccess: (task) => {
      queryClient.setQueryData(queryKeys.tasks.detail(task.id), task)
      invalidateAll()
      toast.success('Task updated')
    },
    onError: (error: Error) =>
      toast.error('Could not update task', error.message),
  })

  /**
   * Status changes are optimistic: the Kanban board must move the card the
   * instant it is dropped. On failure the snapshot is restored.
   */
  const changeStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: TaskStatus }) =>
      taskService.changeStatus(id, status),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.all })
      const previousLists = queryClient.getQueriesData<Page<Task>>({
        queryKey: queryKeys.tasks.lists(),
      })
      const previousDetail = queryClient.getQueryData<Task>(
        queryKeys.tasks.detail(id),
      )

      for (const [key, page] of previousLists) {
        if (!page) continue
        queryClient.setQueryData<Page<Task>>(key, {
          ...page,
          items: page.items.map((task) =>
            task.id === id ? { ...task, status } : task,
          ),
        })
      }
      if (previousDetail) {
        queryClient.setQueryData<Task>(queryKeys.tasks.detail(id), {
          ...previousDetail,
          status,
        })
      }
      return { previousLists, previousDetail, id }
    },
    onError: (error: Error, _variables, context) => {
      for (const [key, page] of context?.previousLists ?? []) {
        queryClient.setQueryData(key, page)
      }
      if (context?.previousDetail) {
        queryClient.setQueryData(
          queryKeys.tasks.detail(context.id),
          context.previousDetail,
        )
      }
      toast.error('Could not change status', error.message)
    },
    onSettled: invalidateAll,
  })

  const deleteTask = useMutation({
    mutationFn: (id: number) => taskService.remove(id),
    onSuccess: () => {
      invalidateAll()
      toast.success('Task deleted')
    },
    onError: (error: Error) =>
      toast.error('Could not delete task', error.message),
  })

  const addComment = useMutation({
    mutationFn: ({ id, comment }: { id: number; comment: string }) =>
      taskService.addComment(id, comment),
    onSuccess: (_comment, { id }) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.comments(id),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.activity(id),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.detail(id),
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all })
    },
    onError: (error: Error) =>
      toast.error('Could not post comment', error.message),
  })

  return { createTask, updateTask, changeStatus, deleteTask, addComment }
}
