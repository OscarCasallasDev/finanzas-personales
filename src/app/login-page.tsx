import { useState, type FormEvent } from 'react'
import { Loader2, LockKeyhole } from 'lucide-react'
import { Brand } from '@/components/layout/brand'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { useSignIn } from '@/hooks/use-session'
import { OWNER_USERNAME } from '@/lib/supabase'
import { toErrorMessage } from '@/lib/utils'

export function LoginPage() {
  const signIn = useSignIn()
  const [username, setUsername] = useState(OWNER_USERNAME)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    if (!username.trim() || !password) {
      setError('Ingresa tu usuario y contraseña.')
      return
    }
    signIn.mutate(
      { username, password },
      {
        onError: (mutationError) => setError(toErrorMessage(mutationError)),
      },
    )
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <main className="w-full max-w-sm rounded-3xl border border-border bg-card p-6 shadow-2xl shadow-black/30 sm:p-7">
        <div className="mb-7 flex flex-col items-center gap-3 text-center">
          <Brand />
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Iniciar sesión</h1>
            <p className="mt-1 text-xs text-muted">Tu información financiera, siempre contigo.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="username">Nombre de usuario</Label>
            <Input
              id="username"
              name="username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Oscar Casallas"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Contraseña</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-expense/30 bg-expense/10 px-3 py-2 text-xs text-expense">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={signIn.isPending}>
            {signIn.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <LockKeyhole className="size-4" />
            )}
            Ingresar
          </Button>
        </form>
      </main>
    </div>
  )
}
