import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { GoalStatus } from '@/types/database'
import { queryKeys } from '@/lib/query-keys'
import {
  addSavingsContribution,
  createSavingsGoal,
  deleteSavingsContribution,
  deleteSavingsGoal,
  listSavingsContributions,
  listSavingsGoals,
  setSavingsGoalStatus,
  updateSavingsGoal,
  type SavingsContributionInput,
  type SavingsGoalInput,
} from '@/services/savings.service'

export function useSavingsGoals() {
  return useQuery({ queryKey: queryKeys.savingsGoals, queryFn: listSavingsGoals })
}

export function useSavingsContributions() {
  return useQuery({
    queryKey: queryKeys.savingsContributions,
    queryFn: listSavingsContributions,
  })
}

function useGoalsInvalidation() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.savingsGoals })
    void queryClient.invalidateQueries({ queryKey: queryKeys.savingsContributions })
    void queryClient.invalidateQueries({ queryKey: queryKeys.transactions })
  }
}

export function useCreateSavingsGoal() {
  const invalidate = useGoalsInvalidation()
  return useMutation({
    mutationFn: (input: SavingsGoalInput) => createSavingsGoal(input),
    onSuccess: invalidate,
  })
}

export function useUpdateSavingsGoal() {
  const invalidate = useGoalsInvalidation()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<SavingsGoalInput> }) =>
      updateSavingsGoal(id, input),
    onSuccess: invalidate,
  })
}

export function useSetSavingsGoalStatus() {
  const invalidate = useGoalsInvalidation()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: GoalStatus }) =>
      setSavingsGoalStatus(id, status),
    onSuccess: invalidate,
  })
}

export function useDeleteSavingsGoal() {
  const invalidate = useGoalsInvalidation()
  return useMutation({
    mutationFn: (id: string) => deleteSavingsGoal(id),
    onSuccess: invalidate,
  })
}

export function useAddSavingsContribution() {
  const invalidate = useGoalsInvalidation()
  return useMutation({
    mutationFn: (input: SavingsContributionInput) => addSavingsContribution(input),
    onSuccess: invalidate,
  })
}

export function useDeleteSavingsContribution() {
  const invalidate = useGoalsInvalidation()
  return useMutation({
    mutationFn: (id: string) => deleteSavingsContribution(id),
    onSuccess: invalidate,
  })
}
