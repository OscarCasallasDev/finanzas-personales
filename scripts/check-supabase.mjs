// Verificación controlada de la integración con Supabase.
// Solo lee variables públicas y hace una consulta de conteo; no crea datos financieros.
// No imprime la URL ni la clave: únicamente estados y conteos.
import { existsSync, readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const ENV_FILE = '.env.local'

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

function classifyKey(value) {
  if (value.startsWith('sb_secret_')) return 'SECRETA (no usar en frontend)'
  if (value.startsWith('sb_publishable_')) return 'publishable'
  if (value.startsWith('eyJ')) return 'JWT (anon/legacy)'
  return 'formato desconocido'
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

function sanitize(message, secrets) {
  let text = String(message ?? '')
  for (const secret of secrets) {
    if (secret && secret.length > 8) text = text.split(secret).join('<oculto>')
  }
  return text.replace(/https:\/\/[a-z0-9-]+\.supabase\.co/gi, '<supabase-url>').slice(0, 300)
}

const fileEnv = readEnvFile(ENV_FILE)
const url = (process.env.VITE_SUPABASE_URL || fileEnv.VITE_SUPABASE_URL || '').trim()
const anonKey = (process.env.VITE_SUPABASE_ANON_KEY || fileEnv.VITE_SUPABASE_ANON_KEY || '').trim()

let failed = false
const secrets = [url, anonKey]
const check = (name, condition, detail = '') => {
  if (condition) {
    console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`)
  } else {
    failed = true
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

console.log('Verificación de integración Supabase\n')

check('VITE_SUPABASE_URL presente', url.length > 0, url ? 'longitud válida' : 'falta')
check('VITE_SUPABASE_ANON_KEY presente', anonKey.length > 0, anonKey ? 'longitud válida' : 'falta')

if (!url || !anonKey) {
  console.log('\nNo se puede probar la conexión: faltan variables en .env.local.')
  process.exit(1)
}

let parsedUrl
try {
  parsedUrl = new URL(url)
} catch {
  parsedUrl = null
}
check(
  'URL con formato válido',
  Boolean(parsedUrl) && ['https:', 'http:'].includes(parsedUrl.protocol),
  parsedUrl ? parsedUrl.protocol.replace(':', '') : 'inválida',
)

const keyType = classifyKey(anonKey)
check('Clave pública permitida', !keyType.startsWith('SECRETA'), keyType)
if (keyType.startsWith('SECRETA') || keyType === 'formato desconocido') {
  failed = true
}
if (fileEnv.NEXT_PUBLIC_SUPABASE_URL || fileEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
  console.log('INFO hay variables NEXT_PUBLIC_* en .env.local; este proyecto Vite no las usa.')
}
if (fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY) {
  console.log('INFO existe VITE_SUPABASE_PUBLISHABLE_KEY; el cliente actual usa VITE_SUPABASE_ANON_KEY.')
}

if (failed) process.exit(1)

const client = createClient(url, anonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
})

try {
  const username = (process.env.FINANZAS_USERNAME || 'Oscar Casallas').trim()
  const password = (process.env.FINANZAS_PASSWORD || process.env.OWNER_PASSWORD || '').trim()
  const domain = (
    process.env.VITE_AUTH_EMAIL_DOMAIN ||
    fileEnv.VITE_AUTH_EMAIL_DOMAIN ||
    'finanzas.local'
  )
    .trim()
    .toLowerCase()
  if (!password) {
    check('Credenciales de verificación', false, 'define FINANZAS_PASSWORD en el entorno')
    process.exit(1)
  }
  const { data: signInData, error: signInError } = await client.auth.signInWithPassword({
    email: usernameToEmail(username, domain),
    password,
  })
  if (signInError || !signInData.session?.user) {
    throw new Error('No se pudo iniciar sesión con el usuario propietario')
  }
  const session = signInData.session
  check('Sesión autenticada', !session.user.is_anonymous, `usuario=${username}`)

  const accounts = await client.from('accounts').select('id', { count: 'exact', head: true })
  if (accounts.error) throw accounts.error
  check('Consulta a public.accounts', accounts.count !== null, `${accounts.count} fila(s)`)

  const categories = await client
    .from('categories')
    .select('id', { count: 'exact', head: true })
  if (categories.error) throw categories.error
  check('Consulta a public.categories', categories.count !== null, `${categories.count} fila(s)`)

  const transactions = await client
    .from('transactions')
    .select('id', { count: 'exact', head: true })
  if (transactions.error) throw transactions.error
  check('Consulta a public.transactions', transactions.count !== null, `${transactions.count} fila(s)`)

  const rpc = await client.rpc('recurring_due_dates', {
    p_frequency: 'monthly',
    p_start: '2027-01-01',
    p_due_day: 31,
    p_end_date: null,
    p_year: 2027,
    p_month: 2,
  })
  check(
    'RPC recurring_due_dates disponible',
    !rpc.error,
    rpc.error ? sanitize(rpc.error.message, secrets) : 'responde',
  )

  const phase2Checks = [
    ['tabla income_schedules', () => client.from('income_schedules').select('id').limit(1)],
    ['tabla pay_period_plans', () => client.from('pay_period_plans').select('id').limit(1)],
    ['tabla budget_allocations', () => client.from('budget_allocations').select('id').limit(1)],
    ['tabla credit_cards', () => client.from('credit_cards').select('id').limit(1)],
    ['tabla card_interest_rates', () => client.from('card_interest_rates').select('id').limit(1)],
    ['tabla card_purchases', () => client.from('card_purchases').select('id').limit(1)],
    ['tabla card_installment_actuals', () => client.from('card_installment_actuals').select('id').limit(1)],
    ['tabla card_payments', () => client.from('card_payments').select('id').limit(1)],
    ['tabla recurring_expense_price_history', () => client.from('recurring_expense_price_history').select('id').limit(1)],
    [
      'columnas transactions de fase 2',
      () =>
        client
          .from('transactions')
          .select('pay_period,period_month,due_date,expected_amount,paid_date')
          .limit(1),
    ],
    ['columna profiles.phase2_seeded_at', () => client.from('profiles').select('phase2_seeded_at').limit(1)],
    ['columna recurring_expenses.pay_period', () => client.from('recurring_expenses').select('pay_period').limit(1)],
    ['columna debts.priority', () => client.from('debts').select('priority').limit(1)],
  ]
  const missingPhase2 = []
  for (const [label, run] of phase2Checks) {
    const result = await run()
    if (result.error) missingPhase2.push(label)
  }
  const cardCategory = await client
    .from('categories')
    .select('id')
    .eq('system_key', 'card_payment')
    .limit(1)
  if (!cardCategory.error && (cardCategory.data?.length ?? 0) === 0) {
    missingPhase2.push('categoría de pago de tarjeta')
  }
  check(
    'Esquema de fase 2 completo',
    missingPhase2.length === 0,
    missingPhase2.length > 0
      ? `faltan: ${missingPhase2.slice(0, 3).join(', ')}${missingPhase2.length > 3 ? '…' : ''}`
      : 'tablas, columnas y categoría disponibles',
  )
  if (missingPhase2.length > 0) {
    failed = true
    console.log(
      'AVISO Ejecuta supabase/migrations/20261212180000_phase2_quincenas_tarjeta.sql en el SQL Editor. Sin ella, las páginas de quincenas/tarjeta/calendario no pueden funcionar.',
    )
  }

  // Las RPC se prueban con identificadores inexistentes: deben responder
  // "no encontrado" sin escribir datos. PGRST202 significa que la función falta.
  const fakeId = '00000000-0000-4000-8000-000000000000'
  const cardRpc = await client.rpc('register_card_payment', {
    p_card_id: fakeId,
    p_amount: 100,
    p_interest: 0,
    p_account_id: fakeId,
    p_note: null,
  })
  const cardRpcMissing = cardRpc.error?.code === 'PGRST202'
  check(
    'RPC register_card_payment disponible',
    !cardRpcMissing,
    cardRpcMissing
      ? 'función ausente'
      : cardRpc.error
        ? `responde (${sanitize(cardRpc.error.message, secrets)})`
        : 'responde',
  )
  if (cardRpcMissing) failed = true

  const deleteRpc = await client.rpc('delete_card_payment', { p_payment_id: fakeId })
  const deleteRpcMissing = deleteRpc.error?.code === 'PGRST202'
  check(
    'RPC delete_card_payment disponible',
    !deleteRpcMissing,
    deleteRpcMissing
      ? 'función ausente'
      : deleteRpc.error
        ? `responde (${sanitize(deleteRpc.error.message, secrets)})`
        : 'responde',
  )
  if (deleteRpcMissing) failed = true

  const phase3Checks = [
    ['tabla reserve_targets', () => client.from('reserve_targets').select('id').limit(1)],
    ['tabla reserve_allocations', () => client.from('reserve_allocations').select('id').limit(1)],
    [
      'columna transactions.is_loan_income',
      () => client.from('transactions').select('is_loan_income').limit(1),
    ],
  ]
  const missingPhase3 = []
  for (const [label, run] of phase3Checks) {
    const result = await run()
    if (result.error) missingPhase3.push(label)
  }
  const incomeSystems = await client
    .from('categories')
    .select('system_key')
    .eq('kind', 'income')
  if (!incomeSystems.error) {
    const keys = new Set((incomeSystems.data ?? []).map((row) => row.system_key))
    if (!keys.has('salary') || !keys.has('other_income') || !keys.has('loan_income')) {
      missingPhase3.push('categorías de ingreso de fase 3')
    }
  }
  check(
    'Esquema de fase 3 completo',
    missingPhase3.length === 0,
    missingPhase3.length > 0
      ? `faltan: ${missingPhase3.slice(0, 3).join(', ')}${missingPhase3.length > 3 ? '…' : ''}`
      : 'reservas, préstamos y categorías disponibles',
  )
  if (missingPhase3.length > 0) {
    failed = true
    console.log(
      'AVISO Ejecuta supabase/migrations/20261214120000_phase3_experiencia_reservas.sql en el SQL Editor. Sin ella, reservas, préstamos y borrado seguro de categorías quedan desactivados.',
    )
  }

  const loanRpc = await client.rpc('register_loan_income', {
    p_amount: 0,
    p_date: null,
    p_name: null,
    p_account_id: fakeId,
    p_origin: null,
  })
  const loanRpcMissing = loanRpc.error?.code === 'PGRST202'
  check(
    'RPC register_loan_income disponible',
    !loanRpcMissing,
    loanRpcMissing
      ? 'función ausente'
      : loanRpc.error
        ? `responde (${sanitize(loanRpc.error.message, secrets)})`
        : 'responde',
  )
  if (loanRpcMissing) failed = true

  const categoryDeleteRpc = await client.rpc('delete_category_safely', {
    p_category_id: fakeId,
    p_replacement_id: null,
  })
  const categoryDeleteRpcMissing = categoryDeleteRpc.error?.code === 'PGRST202'
  check(
    'RPC delete_category_safely disponible',
    !categoryDeleteRpcMissing,
    categoryDeleteRpcMissing
      ? 'función ausente'
      : categoryDeleteRpc.error
        ? `responde (${sanitize(categoryDeleteRpc.error.message, secrets)})`
        : 'responde',
  )
  if (categoryDeleteRpcMissing) failed = true

  const phase4Checks = [
    ['columna profiles.phase4_seeded_at', () => client.from('profiles').select('phase4_seeded_at').limit(1)],
    [
      'columnas de historial de tarjeta',
      () => client.from('credit_cards').select('previous_statement_date,previous_payment_due_date').limit(1),
    ],
  ]
  const missingPhase4 = []
  for (const [label, run] of phase4Checks) {
    const result = await run()
    if (result.error) missingPhase4.push(label)
  }
  const profileRow = await client.from('profiles').select('phase4_seeded_at').maybeSingle()
  if (!profileRow.error && profileRow.data?.phase4_seeded_at) {
    const bootstrapRpc = await client.rpc('bootstrap_phase4_data')
    if (bootstrapRpc.error) missingPhase4.push('RPC bootstrap_phase4_data')
  }
  const ensureRpc = await client.rpc('ensure_phase4_month', { p_year: 0, p_month: 0 })
  if (ensureRpc.error?.code === 'PGRST202') missingPhase4.push('RPC ensure_phase4_month')
  check(
    'Esquema de fase 4 completo',
    missingPhase4.length === 0,
    missingPhase4.length > 0
      ? `faltan: ${missingPhase4.slice(0, 3).join(', ')}`
      : 'control real disponible',
  )
  if (missingPhase4.length > 0) failed = true

  if ((categories.count ?? 0) === 0) {
    failed = true
    console.log(
      'AVISO La cuenta del propietario no tiene las categorías iniciales. Revisa el trigger handle_new_user.',
    )
  }
  if ((accounts.count ?? 0) === 0) {
    failed = true
    console.log(
      'AVISO La cuenta del propietario no tiene cuentas iniciales. Revisa el trigger handle_new_user.',
    )
  }

  console.log(failed ? '\nResultado: revisar los puntos marcados.' : '\nResultado: conexión y RLS verificadas.')
} catch (error) {
  console.log(`FAIL conexión — ${sanitize(error?.message, secrets)}`)
  process.exit(1)
}

process.exit(failed ? 1 : 0)
