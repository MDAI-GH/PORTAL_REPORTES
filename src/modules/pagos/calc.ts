import { pad } from '../../lib/format'
import { estadoGrupo, type PagoRow } from './parser'

export type Moneda = 'clp' | 'uf'
export interface PagoAgg {
  k: string
  name: string
  n: number
  pag: number
  pen: number
  otr: number
  t: number
}

export const valor = (r: PagoRow, m: Moneda) => (m === 'uf' ? r.uf : r.monto)

export function agrupar(rows: PagoRow[], m: Moneda, key: (r: PagoRow) => string, name: (r: PagoRow) => string): PagoAgg[] {
  const map = new Map<string, PagoAgg>()
  for (const r of rows) {
    const k = key(r)
    let a = map.get(k)
    if (!a) map.set(k, (a = { k, name: name(r), n: 0, pag: 0, pen: 0, otr: 0, t: 0 }))
    const v = valor(r, m)
    a.n++
    a.t += v
    const g = estadoGrupo(r.est)
    if (g === 'PAGADO') a.pag += v
    else if (g === 'PENDIENTE') a.pen += v
    else a.otr += v
  }
  return [...map.values()].sort((x, y) => y.t - x.t)
}

export function totales(rows: PagoRow[], m: Moneda): PagoAgg {
  return agrupar(rows, m, () => 't', () => 'Total')[0] || { k: 't', name: 'Total', n: 0, pag: 0, pen: 0, otr: 0, t: 0 }
}

export type Periodo = 'todo' | 'ano' | '12m' | 'mes' | ''

/** Rango de fechas de un período relativo a la fecha de corte. */
export function rangoPeriodo(p: Periodo, corte: string): [string, string] {
  const y = +corte.slice(0, 4)
  const m = +corte.slice(5, 7)
  if (p === 'mes') return [`${y}-${pad(m)}-01`, `${y}-${pad(m)}-31`]
  if (p === 'ano') return [`${y}-01-01`, `${y}-12-31`]
  if (p === '12m') {
    const d = new Date(Date.UTC(y, m - 12, 1))
    return [`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`, `${y}-${pad(m)}-31`]
  }
  return ['', '']
}
