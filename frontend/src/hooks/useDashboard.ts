import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '#/lib/queryKeys'
import { dashboardService } from '#/services/dashboard'

export function useDashboard() {
  return useQuery({
    queryKey: queryKeys.dashboard.all,
    queryFn: () => dashboardService.get(),
    staleTime: 30_000,
  })
}
