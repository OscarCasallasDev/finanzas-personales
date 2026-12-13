import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  createIncomeSchedule,
  deleteIncomeSchedule,
  listIncomeSchedules,
  updateIncomeSchedule,
  type IncomeScheduleInput,
} from '@/services/income-schedules.service'

export function useIncomeSchedules() {
  return useQuery({ queryKey: queryKeys.incomeSchedules, queryFn: listIncomeSchedules })
}

export function useCreateIncomeSchedule() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: IncomeScheduleInput) => createIncomeSchedule(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.incomeSchedules })
    },
  })
}

export function useUpdateIncomeSchedule() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<IncomeScheduleInput> }) =>
      updateIncomeSchedule(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.incomeSchedules })
    },
  })
}

export function useDeleteIncomeSchedule() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteIncomeSchedule(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.incomeSchedules })
    },
  })
}
