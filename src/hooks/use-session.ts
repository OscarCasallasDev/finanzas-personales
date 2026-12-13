import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import { ensureSession } from '@/lib/supabase'

export function useSession() {
  return useQuery({
    queryKey: queryKeys.session,
    queryFn: ensureSession,
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  })
}
