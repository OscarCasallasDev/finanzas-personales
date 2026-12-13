import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

/** Error de negocio con mensaje apto para el usuario. */
export class AppError extends Error {
  readonly code: string | null

  constructor(message: string, options?: { code?: string; cause?: unknown }) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined)
    this.name = 'AppError'
    this.code = options?.code ?? null
  }
}

type ErrorLike = {
  message?: string
  code?: string
  details?: string
  hint?: string
}

function isErrorLike(error: unknown): error is ErrorLike {
  return typeof error === 'object' && error !== null && 'message' in error
}

/**
 * Traduce errores técnicos (PostgreSQL/PostgREST/red) a mensajes en español.
 * No expone SQL ni detalles internos al usuario.
 */
export function toErrorMessage(error: unknown): string {
  if (error instanceof AppError) return error.message

  if (isErrorLike(error)) {
    const code = error.code ?? ''
    switch (code) {
      case '23505':
        return 'Ya existe un registro con esos datos. Verifica el nombre o período.'
      case '23503':
        return 'La operación afecta registros relacionados. Elimina o ajusta primero esos registros.'
      case '23514':
        return 'Los datos no cumplen una regla de validación de la base de datos.'
      case '23502':
        return 'Falta un dato obligatorio para guardar el registro.'
      case '42501':
      case 'PGRST301':
        return 'No tienes permisos para esta operación o la sesión expiró. Recarga la página.'
      case 'PGRST116':
        return 'No se encontró el registro solicitado.'
      case 'P0002':
      case '22023':
        // Mensajes lanzados intencionalmente por nuestras RPC (en español).
        return error.message || 'La operación no es válida.'
      case 'P0001':
        return error.message || 'La operación no pudo completarse.'
      default:
        break
    }

    if (error.message?.includes('Anonymous sign-ins are disabled')) {
      return 'La autenticación anónima está desactivada en Supabase. Actívala en Authentication → Providers → Anonymous.'
    }
    if (error.message?.includes('Failed to fetch') || error.message?.includes('NetworkError')) {
      return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'
    }
    if (error.message?.includes('JWT')) {
      return 'La sesión expiró. Recarga la página para iniciar una nueva sesión anónima.'
    }
  }

  if (error instanceof Error) return error.message
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.'
}

export function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
