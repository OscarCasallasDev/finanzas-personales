import { Database, FileText, KeyRound, ShieldCheck, Terminal, UserRoundCheck } from 'lucide-react'
import { Brand } from '@/components/layout/brand'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'

const STEPS = [
  {
    icon: Database,
    title: 'Crea un proyecto en Supabase',
    body: 'Entra a supabase.com, crea un proyecto nuevo (plan gratuito) y guarda la contraseña de la base de datos. La región São Paulo suele tener menor latencia desde Colombia.',
  },
  {
    icon: UserRoundCheck,
    title: 'Habilita la autenticación anónima',
    body: 'En el panel: Authentication → Providers → Anonymous → activa "Enable anonymous sign-ins" y guarda. La app crea la sesión sola, sin pantalla de login.',
  },
  {
    icon: FileText,
    title: 'Ejecuta la migración SQL',
    body: 'Abre SQL Editor → New query, pega el contenido completo de supabase/migrations/20261201090000_init_finanzas.sql y pulsa Run. Esto crea tablas, RLS, funciones atómicas, categorías iniciales y la cuenta "Efectivo".',
  },
  {
    icon: KeyRound,
    title: 'Copia las credenciales públicas',
    body: 'En Project Settings → API copia "Project URL" y la clave "anon public". Nunca uses ni expongas la clave service_role en el frontend.',
  },
  {
    icon: Terminal,
    title: 'Configura las variables locales',
    body: 'Crea un archivo .env.local en la raíz del proyecto (puedes copiar .env.example) con las dos variables y reinicia el servidor.',
  },
  {
    icon: ShieldCheck,
    title: 'Verifica el acceso',
    body: 'Recarga la aplicación. Se creará una identidad anónima persistente en este navegador y verás el dashboard vacío listo para registrar tus finanzas.',
  },
]

export function SetupScreen() {
  return (
    <div className="min-h-dvh px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <Brand />

        <div className="space-y-3">
          <Badge variant="warning">Configuración pendiente</Badge>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Conecta tu base de datos para empezar
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted">
            La aplicación está implementada, pero faltan las credenciales de Supabase. No se
            muestran datos de ejemplo ni se simula una conexión: hasta configurar el proyecto,
            no hay persistencia disponible.
          </p>
        </div>

        <Card className="p-5 sm:p-7">
          <ol className="space-y-5">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-3.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-border bg-elevated text-xs font-semibold text-primary">
                  {index + 1}
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <step.icon className="size-3.5 text-subtle" />
                    {step.title}
                  </p>
                  <p className="text-sm leading-relaxed text-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-6 space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-subtle">
              Contenido de .env.local
            </p>
            <pre className="overflow-x-auto rounded-xl border border-border bg-background/80 p-4 text-xs leading-relaxed text-muted">
              <code>{`VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=TU_CLAVE_ANON_PUBLICA`}</code>
            </pre>
            <p className="text-xs leading-relaxed text-subtle">
              En Vercel: Project → Settings → Environment Variables, agrega las mismas dos
              variables para Production y Preview, y vuelve a desplegar.
            </p>
          </div>
        </Card>

        <Card className="border-warning/25 bg-warning/[0.04] p-5">
          <p className="text-sm font-medium text-warning">Importante sobre la identidad anónima</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            La sesión anónima se guarda en el almacenamiento de este navegador. Si borras los
            datos del sitio, usas modo incógnito o cambias de dispositivo, se crea otra identidad
            y no verás los registros anteriores. Exporta un respaldo periódico desde
            Configuración.
          </p>
        </Card>

        <p className="pb-4 text-center text-xs text-subtle">
          Instrucciones ampliadas en README.md · Reglas del proyecto en AGENTS.md
        </p>
      </div>
    </div>
  )
}
