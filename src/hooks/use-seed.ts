import { useMutation } from '@tanstack/react-query'
import { seedPhase2Data } from '@/services/seed.service'
import { useSeedInvalidation } from './use-profile'

export function useSeedPhase2Data() {
  const invalidate = useSeedInvalidation()
  return useMutation({
    mutationFn: () => seedPhase2Data(),
    onSuccess: invalidate,
  })
}
