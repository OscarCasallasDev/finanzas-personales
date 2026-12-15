// Configura la cuenta permanente del propietario sin perder el UUID ni los movimientos.
// Requiere secretos administrativos SOLO en el entorno local/servidor:
//   SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL (o VITE_SUPABASE_URL en .env.local)
//   OWNER_PASSWORD, opcionalmente OWNER_USERNAME y --user-id <uuid>
// Nunca sube ni imprime secretos. La operación es idempotente.
import { existsSync, readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const args = process.argv.slice(2)
function argValue(name) {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}

function readEnvFile(path) {
  if (!existsSync(path)) return {}
  const values = {}
  for (const rawLine of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const separator = line.indexOf('=')
    if (separator < 0) continue
    const name = line.slice(0, separator).trim()
    let value = line.slice(separator + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1).trim()
    }
    values[name] = value
  }
  return values
}

function normalizeUsername(username) {
  return String(username)
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

function usernameToEmail(username, domain) {
  const local = normalizeUsername(username)
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
  return `${local}@${domain}`
}

const fileEnv = readEnvFile('.env.local')
const url = (process.env.SUPABASE_URL || fileEnv.VITE_SUPABASE_URL || '').trim()
const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
const username = (process.env.OWNER_USERNAME || 'Oscar Casallas').trim()
const password = (process.env.OWNER_PASSWORD || argValue('--password') || '').trim()
const domain =
  (process.env.VITE_AUTH_EMAIL_DOMAIN || fileEnv.VITE_AUTH_EMAIL_DOMAIN || 'finanzas.local')
    .trim()
    .toLowerCase()
const explicitUserId = argValue('--user-id')

if (!url || !serviceKey) {
  console.error(
    'Falta SUPABASE_URL/VITE_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el entorno. No se modificó nada.',
  )
  process.exit(1)
}
if (!password || password.length < 6) {
  console.error('Define OWNER_PASSWORD (mínimo 6 caracteres) o usa --password. No se modificó nada.')
  process.exit(1)
}
if (serviceKey.startsWith('sb_publishable_') || serviceKey.startsWith('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9')) {
  // El JWT anon también empieza con eyJ; solo advertimos si no es service_role.
  if (!serviceKey.startsWith('sb_secret_') && serviceKey.split('.').length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(serviceKey.split('.')[1], 'base64url').toString('utf8'))
      if (payload.role && payload.role !== 'service_role') {
        console.error('La clave entregada no tiene rol service_role. No se modificó nada.')
        process.exit(1)
      }
    } catch {
      // Si no es JWT, se intenta con sb_secret_.
    }
  }
}

const email = usernameToEmail(username, domain)
const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})

async function countTransactions(userId) {
  const { count, error } = await admin
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
  if (error) return null
  return count ?? 0
}

async function listAllUsers() {
  const users = []
  let page = 1
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    users.push(...(data.users ?? []))
    if ((data.users ?? []).length < 200) break
    page += 1
  }
  return users
}

try {
  const users = await listAllUsers()
  let target = explicitUserId ? users.find((user) => user.id === explicitUserId) : null
  if (explicitUserId && !target) {
    throw new Error('No existe un usuario con el UUID indicado.')
  }
  if (!target) {
    target = users.find((user) => user.email?.toLowerCase() === email.toLowerCase()) ?? null
  }
  if (!target) {
    const candidates = []
    for (const user of users.filter((item) => item.is_anonymous)) {
      const count = await countTransactions(user.id)
      if (count && count > 0) candidates.push({ user, count })
    }
    if (candidates.length === 1) {
      target = candidates[0].user
    } else if (candidates.length > 1) {
      throw new Error(
        `Hay ${candidates.length} identidades anónimas con movimientos. Indica --user-id <uuid> de la del celular.`,
      )
    } else {
      throw new Error(
        'No se encontró la identidad anónima con datos ni la cuenta del propietario. Indica --user-id <uuid>.',
      )
    }
  }
  if (target.email && target.email.toLowerCase() !== email.toLowerCase()) {
    throw new Error(
      'El usuario seleccionado ya tiene otro correo. Revisa manualmente antes de continuar.',
    )
  }

  const before = await countTransactions(target.id)
  const { data, error } = await admin.auth.admin.updateUserById(target.id, {
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: username, username },
  })
  if (error) throw error
  const updated = data.user
  if (!updated || updated.id !== target.id) {
    throw new Error('Supabase no conservó el UUID del usuario.')
  }

  await admin.from('profiles').update({ display_name: username }).eq('id', target.id)
  const after = await countTransactions(target.id)
  console.log(`Cuenta lista para "${username}".`)
  console.log(`UUID conservado: ${target.id}`)
  console.log(`Movimientos antes: ${before ?? 'n/d'} · después: ${after ?? 'n/d'}`)
  if (before !== null && after !== null && before !== after) {
    throw new Error('El número de movimientos cambió durante la operación.')
  }
  console.log('Correo interno y contraseña actualizados (no se muestran por seguridad).')
} catch (error) {
  console.error(`Error: ${String(error?.message ?? error).slice(0, 240)}`)
  process.exit(1)
}
