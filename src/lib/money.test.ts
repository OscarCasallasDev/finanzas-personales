import { describe, expect, it } from 'vitest'
import {
  centsFromNumeric,
  formatAmountInput,
  formatCentsForInput,
  formatCOP,
  formatPercent,
  numericFromCents,
  parseAmountInput,
  parseAmountOrZero,
  percentOf,
  sumCents,
} from '@/lib/money'

describe('Dinero en centavos', () => {
  it('convierte valores numeric de PostgreSQL a centavos enteros', () => {
    expect(centsFromNumeric('1250000.00')).toBe(125_000_000)
    expect(centsFromNumeric('1250000.50')).toBe(125_000_050)
    expect(centsFromNumeric(0.29)).toBe(29)
    expect(centsFromNumeric(null)).toBe(0)
    expect(numericFromCents(125_000_050)).toBe(1_250_000.5)
  })

  it('interpreta el formato colombiano (punto de miles, coma decimal)', () => {
    expect(parseAmountInput('1.250.000')).toBe(125_000_000)
    expect(parseAmountInput('1.250.000,50')).toBe(125_000_050)
    expect(parseAmountInput('1,5')).toBe(150)
    expect(parseAmountInput('$ 350.000')).toBe(35_000_000)
    expect(parseAmountInput('0')).toBe(0)
    expect(parseAmountInput('abc')).toBeNull()
    expect(parseAmountInput('')).toBeNull()
  })

  it('admite cero o vacío para saldos iniciales', () => {
    expect(parseAmountOrZero('')).toBe(0)
    expect(parseAmountOrZero('0')).toBe(0)
    expect(parseAmountOrZero('500.000')).toBe(50_000_000)
    expect(parseAmountOrZero('texto')).toBeNull()
  })

  it('formatea montos en COP sin errores de punto flotante', () => {
    expect(formatCOP(125_000_000)).toBe('$ 1.250.000')
    expect(formatCOP(125_000_050)).toBe('$ 1.250.000,50')
    expect(formatCOP(-125_000_000)).toBe('-$ 1.250.000')
    expect(formatPercent(62.5)).toBe('62,5%')
    expect(percentOf(25_000, 100_000)).toBe(25)
    expect(sumCents([10, 20, 30])).toBe(60)
  })

  it('redondea correctamente al convertir decimales', () => {
    // 0.1 + 0.2 en centavos debe ser exactamente 30.
    expect(Math.round(0.1 * 100) + Math.round(0.2 * 100)).toBe(30)
    expect(centsFromNumeric('0.10') + centsFromNumeric('0.20')).toBe(30)
  })

  it('formatea y rellena el input de montos', () => {
    expect(formatAmountInput('1250000')).toBe('1.250.000')
    expect(formatAmountInput('1250000,5')).toBe('1.250.000,5')
    expect(formatCentsForInput(125_000_050)).toBe('1.250.000,50')
    expect(formatCentsForInput(0)).toBe('0')
  })
})
