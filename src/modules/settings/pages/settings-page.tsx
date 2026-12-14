import { useMemo, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Copy,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  Palette,
  Pencil,
  Percent,
  Plus,
  ShieldCheck,
  Smartphone,
  Tags,
  Target,
  Trash2,
  Wallet,
  Repeat,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/shared/page-header'
import { SeedInitialDataCard } from '@/components/shared/seed-initial-data'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { CategoryDot } from '@/components/shared/entity-selects'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import { useBudgetSettings } from '@/hooks/use-budgets'
import { useCategories, useSetCategoryActive } from '@/hooks/use-categories'
import { useSession } from '@/hooks/use-session'
import { useTransactions } from '@/hooks/use-transactions'
import { useAccounts } from '@/hooks/use-accounts'
import { DistributionSettingsDialog } from '@/modules/budgets/components/distribution-settings-dialog'
import { CategoryDialog } from '../components/category-dialog'
import { CategoryDeleteDialog } from '../components/category-delete-dialog'
import { getIncomeFormCategories } from '@/lib/categories'
import { usePhase3Ready } from '@/hooks/use-reserves'
import { BUCKET_LABELS } from '@/lib/labels'
import { buildCsv, type CsvColumn } from '@/lib/csv'
import { todayISO } from '@/lib/dates'
import { numericFromCents } from '@/lib/money'
import { buildBackup } from '@/services/export.service'
import { downloadFile, toErrorMessage } from '@/lib/utils'
import type { Category, Transaction } from '@/types/domain'

export function SettingsPage() {
  const toast = useToast()
  const session = useSession()
  const categoriesQuery = useCategories()
  const transactionsQuery = useTransactions()
  const accountsQuery = useAccounts()
  const settingsQuery = useBudgetSettings()
  const setActiveMutation = useSetCategoryActive()
  const phase3Ready = usePhase3Ready()

  const [tab, setTab] = useState<'expense' | 'income'>('expense')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [archivingCategory, setArchivingCategory] = useState<Category | null>(null)
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null)
  const [distributionOpen, setDistributionOpen] = useState(false)
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null)

  const categories = categoriesQuery.data ?? []
  const transactions = transactionsQuery.data ?? []
  const accounts = accountsQuery.data ?? []
  const settings = settingsQuery.data ?? { needsPct: 50, wantsPct: 30, savingsPct: 20 }
  const userId = session.data?.user.id

  const usageByCategory = useMemo(() => {
    const map = new Map<string, number>()
    for (const transaction of transactions) {
      if (!transaction.categoryId) continue
      map.set(transaction.categoryId, (map.get(transaction.categoryId) ?? 0) + 1)
    }
    return map
  }, [transactions])

  const activeCountByKind = useMemo(
    () => ({
      expense: categories.filter((category) => category.kind === 'expense' && category.isActive)
        .length,
      income: categories.filter((category) => category.kind === 'income' && category.isActive)
        .length,
    }),
    [categories],
  )

  const openCreate = () => {
    setEditingCategory(null)
    setDialogOpen(true)
  }

  const copyUserId = async () => {
    if (!userId) return
    try {
      await navigator.clipboard.writeText(userId)
      toast.success('ID de identidad copiado.')
    } catch {
      toast.error('El navegador no permitió copiar el ID.')
    }
  }

  const handleExportBackup = async () => {
    setExporting('json')
    try {
      const backup = await buildBackup()
      downloadFile(
        `respaldo-finanzas-${todayISO()}.json`,
        JSON.stringify(backup, null, 2),
        'application/json',
      )
      toast.success('Respaldo completo descargado.')
    } catch (error) {
      toast.error(toErrorMessage(error))
    } finally {
      setExporting(null)
    }
  }

  const handleExportCsv = () => {
    setExporting('csv')
    try {
      const categoryMap = new Map(categories.map((category) => [category.id, category.name]))
      const accountMap = new Map(accounts.map((account) => [account.id, account.name]))
      const columns: CsvColumn<Transaction>[] = [
        { header: 'Fecha', value: (row) => row.date },
        { header: 'Tipo', value: (row) => row.type },
        { header: 'Estado', value: (row) => row.status },
        { header: 'Nombre', value: (row) => row.name },
        {
          header: 'Categoría',
          value: (row) => (row.categoryId ? (categoryMap.get(row.categoryId) ?? '') : ''),
        },
        { header: 'Cuenta', value: (row) => accountMap.get(row.accountId) ?? '' },
        {
          header: 'Cuenta destino',
          value: (row) =>
            row.transferAccountId ? (accountMap.get(row.transferAccountId) ?? '') : '',
        },
        { header: 'Valor COP', value: (row) => numericFromCents(row.amountCents) },
        { header: 'Descripción', value: (row) => row.description ?? '' },
      ]
      downloadFile(`movimientos-${todayISO()}.csv`, buildCsv(transactions, columns), 'text/csv')
      toast.success('CSV de movimientos descargado.')
    } finally {
      setExporting(null)
    }
  }

  const toggleArchiveButton = (category: Category) => {
    if (category.isActive) {
      setArchivingCategory(category)
      return
    }
    setActiveMutation.mutate(
      { id: category.id, isActive: true },
      {
        onSuccess: () => toast.success('Categoría reactivada.'),
        onError: (error) => toast.error(toErrorMessage(error)),
      },
    )
  }

  const renderCategoryList = (kind: 'expense' | 'income') => {
    const items =
      kind === 'income'
        ? getIncomeFormCategories(categories)
        : categories.filter((category) => category.kind === 'expense')
    if (items.length === 0) {
      return (
        <p className="py-8 text-center text-sm text-subtle">
          No hay categorías de {kind === 'expense' ? 'gasto' : 'ingreso'}.
        </p>
      )
    }

    return (
      <div className="divide-y divide-border/70">
        {items.map((category) => {
          const usage = usageByCategory.get(category.id) ?? 0
          const isIncome = kind === 'income'
          const isSystem = Boolean(category.systemKey)
          const isLastActive = category.isActive && activeCountByKind[category.kind] <= 1
          const archiveDisabled = isSystem || isLastActive
          const deleteDisabled = isLastActive || !phase3Ready
          return (
            <div key={category.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <CategoryDot color={category.color} className="size-2.5" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-medium">{category.name}</p>
                    {isIncome && <Badge variant="outline">Fija</Badge>}
                    {!isIncome && category.isDefault && <Badge variant="muted">Inicial</Badge>}
                    {!category.isActive && <Badge variant="muted">Archivada</Badge>}
                    {!isIncome && isSystem && <Badge variant="outline">Sistema</Badge>}
                  </div>
                  <p className="text-[11px] text-subtle">
                    {category.kind === 'expense' && category.bucket
                      ? BUCKET_LABELS[category.bucket]
                      : 'Ingreso'}{' '}
                    · {usage} {usage === 1 ? 'movimiento' : 'movimientos'}
                  </p>
                </div>
              </div>
              {!isIncome && (
                <div className="flex items-center justify-end gap-0.5">
                  <Button
                    variant="ghost"
                    size="iconSm"
                    aria-label="Editar categoría"
                    title="Editar"
                    onClick={() => {
                      setEditingCategory(category)
                      setDialogOpen(true)
                    }}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="iconSm"
                    aria-label={category.isActive ? 'Archivar categoría' : 'Reactivar categoría'}
                    title={
                      category.isActive
                        ? isSystem
                          ? 'Categoría del sistema: no se puede archivar'
                          : isLastActive
                            ? 'Debe quedar al menos una categoría activa de este tipo'
                            : 'Archivar'
                        : 'Reactivar'
                    }
                    disabled={category.isActive && archiveDisabled}
                    onClick={() => toggleArchiveButton(category)}
                  >
                    {category.isActive ? (
                      <Archive className="size-4" />
                    ) : (
                      <ArchiveRestore className="size-4" />
                    )}
                  </Button>
                  {!isSystem && phase3Ready && (
                    <Button
                      variant="ghost"
                      size="iconSm"
                      aria-label="Eliminar categoría"
                      title={
                        isLastActive
                          ? 'Debe quedar al menos una categoría activa de gasto'
                          : 'Eliminar'
                      }
                      className="text-expense hover:bg-expense/10"
                      disabled={deleteDisabled}
                      onClick={() => setDeletingCategory(category)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Configuración"
        description="Cuentas, categorías, respaldos y preferencias."
      />

      <div className="mb-4">
        <SeedInitialDataCard />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Tags className="size-4 text-primary" />
                Categorías
              </CardTitle>
              <CardDescription>
                Gastos: crea, edita, archiva o elimina. Ingresos: solo Salario y Otros ingresos.
              </CardDescription>
            </div>
            {tab === 'expense' && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="size-3.5" />
                Nueva categoría
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {categoriesQuery.isError ? (
              <p className="py-8 text-center text-sm text-expense">
                {toErrorMessage(categoriesQuery.error)}
              </p>
            ) : categoriesQuery.isPending ? (
              <p className="py-8 text-center text-sm text-subtle">Cargando categorías…</p>
            ) : (
              <Tabs value={tab} onValueChange={(value) => setTab(value as 'expense' | 'income')}>
                <TabsList>
                  <TabsTrigger value="expense">
                    Gastos ({categories.filter((category) => category.kind === 'expense').length})
                  </TabsTrigger>
                  <TabsTrigger value="income">
                    Ingresos ({getIncomeFormCategories(categories).length})
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="expense">{renderCategoryList('expense')}</TabsContent>
                <TabsContent value="income">{renderCategoryList('income')}</TabsContent>
              </Tabs>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Administrar</CardTitle>
              <CardDescription>Accesos y preferencias regionales.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-1">
                <Button variant="secondary" size="sm" className="justify-start" asChild>
                  <Link to="/cuentas">
                    <Wallet className="size-3.5" />
                    Cuentas
                  </Link>
                </Button>
                <Button variant="secondary" size="sm" className="justify-start" asChild>
                  <Link to="/gastos-fijos">
                    <Repeat className="size-3.5" />
                    Gastos fijos
                  </Link>
                </Button>
                <Button variant="secondary" size="sm" className="justify-start" asChild>
                  <Link to="/reservas">
                    <Target className="size-3.5" />
                    Reservas
                  </Link>
                </Button>
              </div>
              <p className="rounded-xl border border-border bg-surface/50 p-3 text-[11px] leading-relaxed text-subtle">
                Moneda: COP · Formato: $ 500.000 · Fechas: 15 dic 2026 · Zona horaria:
                America/Bogota.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Percent className="size-4 text-primary" />
                Distribución 50/30/20
              </CardTitle>
              <CardDescription>Referencia editable, no obligatoria.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex h-2 overflow-hidden rounded-full bg-elevated">
                <div
                  className="h-full bg-info"
                  style={{ width: `${settings.needsPct}%` }}
                  title="Necesidades"
                />
                <div
                  className="h-full bg-warning"
                  style={{ width: `${settings.wantsPct}%` }}
                  title="Deseos"
                />
                <div
                  className="h-full bg-primary"
                  style={{ width: `${settings.savingsPct}%` }}
                  title="Ahorro"
                />
              </div>
              <ul className="space-y-1.5 text-xs">
                <li className="flex justify-between">
                  <span className="text-muted">Necesidades</span>
                  <span className="font-medium">{settings.needsPct}%</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted">Deseos</span>
                  <span className="font-medium">{settings.wantsPct}%</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted">Ahorro</span>
                  <span className="font-medium">{settings.savingsPct}%</span>
                </li>
              </ul>
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => setDistributionOpen(true)}
              >
                <Target className="size-3.5" />
                Ajustar porcentajes
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DatabaseBackup className="size-4 text-primary" />
                Respaldos y exportación
              </CardTitle>
              <CardDescription>Descarga tus datos y guárdalos fuera de Supabase.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-start"
                onClick={() => void handleExportBackup()}
                disabled={exporting !== null}
              >
                <Download className="size-3.5" />
                Respaldo completo JSON
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-start"
                onClick={handleExportCsv}
                disabled={exporting !== null}
              >
                <FileSpreadsheet className="size-3.5" />
                Movimientos CSV ({transactions.length})
              </Button>
              <div className="mt-2 rounded-xl border border-border bg-surface/50 p-3 text-[11px] leading-relaxed text-subtle">
                <p className="font-medium text-muted">Respaldo externo de PostgreSQL</p>
                <p className="mt-1">
                  Usa la cadena de conexión de Supabase (Database Settings) con pg_dump:
                </p>
                <code className="mt-1.5 block overflow-x-auto rounded bg-background/70 px-2 py-1.5 text-[10px]">
                  pg_dump "postgresql://…" -Fc -f finanzas.dump
                </code>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                Identidad y seguridad
              </CardTitle>
              <CardDescription>Sesión anónima protegida por RLS.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="income">Anónima</Badge>
                <Badge variant="outline">Sin login</Badge>
                <Badge variant="outline">RLS activo</Badge>
              </div>
              {userId && (
                <div className="rounded-xl border border-border bg-surface/50 p-2.5">
                  <p className="text-[10px] uppercase tracking-wide text-subtle">ID de identidad</p>
                  <div className="mt-1 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate text-[11px] text-muted">{userId}</code>
                    <Button
                      variant="ghost"
                      size="iconSm"
                      aria-label="Copiar ID"
                      title="Copiar ID"
                      onClick={() => void copyUserId()}
                    >
                      <Copy className="size-3.5" />
                    </Button>
                  </div>
                </div>
              )}
              <p className="text-[11px] leading-relaxed text-muted">
                La identidad se conserva en este navegador. Si borras los datos del sitio, usas
                modo incógnito o cambias de dispositivo, se crea una identidad nueva y no podrás
                ver estos registros. Mantén un respaldo periódico.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="size-4 text-primary" />
                Instalar la aplicación
              </CardTitle>
              <CardDescription>PWA instalable, sin sincronización offline.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-[11px] leading-relaxed text-muted">
              <p>
                <span className="text-foreground">Android / escritorio:</span> menú del navegador →
                “Instalar aplicación” o “Añadir a pantalla de inicio”.
              </p>
              <p>
                <span className="text-foreground">iPhone / iPad:</span> Safari → Compartir →
                “Añadir a pantalla de inicio”.
              </p>
              <p className="text-subtle">
                Los movimientos requieren conexión: se guardan cuando el servidor los confirma.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-start gap-2 p-4 text-[11px] leading-relaxed text-subtle">
              <Palette className="mt-0.5 size-3.5 shrink-0 text-primary" />
              Moneda COP · separador de miles “.” · decimal “,” · zona horaria
              America/Bogota. Las fechas se guardan sin hora para evitar desplazamientos.
            </CardContent>
          </Card>
        </div>
      </div>

      <CategoryDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        category={editingCategory}
        defaultKind={tab}
      />

      <DistributionSettingsDialog
        open={distributionOpen}
        onOpenChange={setDistributionOpen}
      />

      <CategoryDeleteDialog
        open={deletingCategory !== null}
        onOpenChange={(open) => !open && setDeletingCategory(null)}
        category={deletingCategory}
        categories={categories}
      />

      <ConfirmDialog
        open={archivingCategory !== null}
        onOpenChange={(open) => !open && setArchivingCategory(null)}
        title="Archivar categoría"
        description={`"${archivingCategory?.name ?? ''}" dejará de estar disponible para movimientos nuevos. Los movimientos y presupuestos históricos se conservan. Puedes reactivarla cuando quieras.`}
        confirmLabel="Archivar categoría"
        destructive={false}
        isPending={setActiveMutation.isPending}
        onConfirm={() => {
          if (!archivingCategory) return
          setActiveMutation.mutate(
            { id: archivingCategory.id, isActive: false },
            {
              onSuccess: () => {
                toast.success('Categoría archivada.')
                setArchivingCategory(null)
              },
              onError: (error) => toast.error(toErrorMessage(error)),
            },
          )
        }}
      />
    </>
  )
}
