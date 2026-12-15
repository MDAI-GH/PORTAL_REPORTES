import { dayNumber } from '../../lib/format'
import type { ProvRow } from './parser'

export type AgingBase = 'venc' | 'emi'
export const TRAMOS = [
  { k: 'pv', label: 'Por vencer', color: 'var(--t0)' },
  { k: 'b30', label: 'Hasta 30 días', color: 'var(--t1)' },
  { k: 'b60', label: 'Más de 30', color: 'var(--t2)' },
  { k: 'b90', label: 'Más de 60', color: 'var(--t3)' },
  { k: 'b90p', label: 'Más de 90', color: 'var(--t4)' },
] as const
export type TramoKey = (typeof TRAMOS)[number]['k']

/** Días = fecha de corte − fecha de vencimiento (o emisión). null si no hay fecha. */
export function dias(r: ProvRow, corte: string, base: AgingBase = 'venc'): number | null {
  const f = base === 'venc' ? r.fv : r.fe
  return f ? dayNumber(corte) - dayNumber(f) : null
}

/** Tramo: Por vencer si días ≤ 0 (o sin fecha). */
export function tramo(d: number | null): TramoKey {
  if (d === null || d <= 0) return 'pv'
  return d <= 30 ? 'b30' : d <= 60 ? 'b60' : d <= 90 ? 'b90' : 'b90p'
}

export interface AgingAgg {
  k: string
  name: string
  rut: string
  n: number
  pv: number
  b30: number
  b60: number
  b90: number
  b90p: number
  t: number
}

/** Agrupa la deuda (−saldo) por tramo. */
export function agrupar(rows: ProvRow[], corte: string, base: AgingBase, key: (r: ProvRow) => string, name: (r: ProvRow) => string): AgingAgg[] {
  const m = new Map<string, AgingAgg>()
  for (const r of rows) {
    const k = key(r)
    let a = m.get(k)
    if (!a) m.set(k, (a = { k, name: name(r), rut: r.rut, n: 0, pv: 0, b30: 0, b60: 0, b90: 0, b90p: 0, t: 0 }))
    const v = -r.saldo
    a[tramo(dias(r, corte, base))] += v
    a.t += v
    a.n++
  }
  return [...m.values()].sort((x, y) => y.t - x.t)
}

export function totales(rows: ProvRow[], corte: string, base: AgingBase): AgingAgg {
  return agrupar(rows, corte, base, () => 'total', () => 'Total')[0] || { k: 'total', name: 'Total', rut: '', n: 0, pv: 0, b30: 0, b60: 0, b90: 0, b90p: 0, t: 0 }
}

/** Deuda vencida: siempre según fecha de vencimiento (días > 0). */
export function deudaVencida(rows: ProvRow[], corte: string): number {
  return rows.reduce((s, r) => {
    const d = dias(r, corte, 'venc')
    return d !== null && d > 0 ? s - r.saldo : s
  }, 0)
}
