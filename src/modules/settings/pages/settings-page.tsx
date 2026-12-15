import { useMemo, useState, type FormEvent } from 'react'
import {
  Archive,
  ArchiveRestore,
  KeyRound,
  LogOut,
  Pencil,
  PiggyBank,
  Plus,
  Repeat,
  Tags,
  Trash2,
  Wallet,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/shared/page-header'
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
import { Input, Label } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast'
import { useCategories, useSetCategoryActive } from '@/hooks/use-categories'
import { useChangePassword, useSignOut } from '@/hooks/use-session'
import { CategoryDialog } from '../components/category-dialog'
import { CategoryDeleteDialog } from '../components/category-delete-dialog'
import { getIncomeFormCategories } from '@/lib/categories'
import { usePhase3Ready } from '@/hooks/use-reserves'
import { BUCKET_LABELS } from '@/lib/labels'
import { toErrorMessage } from '@/lib/utils'
import type { Category } from '@/types/domain'

export function SettingsPage() {
  const toast = useToast()
  const categoriesQuery = useCategories()
  const setActiveMutation = useSetCategoryActive()
  const phase3Ready = usePhase3Ready()
  const signOut = useSignOut()
  const changePassword = useChangePassword()

  const [tab, setTab] = useState<'expense' | 'income'>('expense')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [archivingCategory, setArchivingCategory] = useState<Category | null>(null)
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const categories = categoriesQuery.data ?? []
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

  const handleChangePassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (newPassword.length < 6) {
      toast.error('La nueva contraseña debe tener al menos 6 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('Las contraseñas nuevas no coinciden.')
      return
    }
    changePassword.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          toast.success('Contraseña actualizada.')
          setCurrentPassword('')
          setNewPassword('')
          setConfirmPassword('')
        },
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
                      : 'Ingreso'}
                    {category.kind === 'expense' && category.bucket ? ' · Gasto' : ''}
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
                    title={category.isActive ? 'Archivar' : 'Reactivar'}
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
                      title="Eliminar"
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
      <PageHeader title="Configuración" description="Categorías, acceso y ajustes personales." />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Tags className="size-4 text-primary" />
                Categorías
              </CardTitle>
              <CardDescription>
                Crea, edita, archiva o elimina tus categorías de gasto.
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
              <CardDescription>Accesos directos a tus finanzas.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button variant="secondary" size="sm" className="w-full justify-start" asChild>
                <Link to="/cuentas">
                  <Wallet className="size-3.5" />
                  Cuentas y saldos
                </Link>
              </Button>
              <Button variant="secondary" size="sm" className="w-full justify-start" asChild>
                <Link to="/gastos-fijos">
                  <Repeat className="size-3.5" />
                  Gastos fijos
                </Link>
              </Button>
              <Button variant="secondary" size="sm" className="w-full justify-start" asChild>
                <Link to="/ahorros">
                  <PiggyBank className="size-3.5" />
                  Ahorro
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="size-4 text-primary" />
                Cambiar contraseña
              </CardTitle>
              <CardDescription>Actualiza tu acceso cuando quieras.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleChangePassword} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="current-password">Contraseña actual</Label>
                  <Input
                    id="current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-password">Nueva contraseña</Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirm-password">Confirmar contraseña</Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                  />
                </div>
                <Button type="submit" variant="secondary" size="sm" className="w-full" disabled={changePassword.isPending}>
                  Guardar contraseña
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-2 p-4">
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-start"
                onClick={() => setLogoutOpen(true)}
              >
                <LogOut className="size-3.5" />
                Cerrar sesión
              </Button>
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
        description={`"${archivingCategory?.name ?? ''}" dejará de estar disponible para movimientos nuevos. Los movimientos históricos se conservan. Puedes reactivarla cuando quieras.`}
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

      <ConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title="Cerrar sesión"
        description="Volverás a la pantalla de acceso. Tus datos quedan guardados."
        confirmLabel="Cerrar sesión"
        destructive={false}
        isPending={signOut.isPending}
        onConfirm={() =>
          signOut.mutate(undefined, {
            onError: (error) => toast.error(toErrorMessage(error)),
          })
        }
      />
    </>
  )
}
