import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query-keys'
import {
  changeOwnerPassword,
  getCurrentSession,
  signInWithUsername,
  signOutUser,
} from '@/lib/supabase'

export function useSession() {
  return useQuery({
    queryKey: queryKeys.session,
    queryFn: getCurrentSession,
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  })
}

export function useSignIn() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ username, password }: { username: string; password: string }) =>
      signInWithUsername(username, password),
    onSuccess: (session) => {
      queryClient.clear()
      queryClient.setQueryData(queryKeys.session, session)
    },
  })
}

export function useSignOut() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => signOutUser(),
    onSuccess: () => {
      queryClient.clear()
      queryClient.setQueryData(queryKeys.session, null)
    },
  })
}

export function useChangePassword() {
  return useMutation({
    mutationFn: ({
      currentPassword,
      newPassword,
    }: {
      currentPassword: string
      newPassword: string
    }) => changeOwnerPassword(currentPassword, newPassword),
  })
}
