import { CR_CODES, type CrRow } from './parser'

export type Vals = Record<string, number> & { t: number }
const zero = (): Vals => Object.assign({ t: 0 }, Object.fromEntries(CR_CODES.map((c) => [c, 0])))

export interface PivotChild {
  k: string
  rut: string
  v: Vals
}
export interface PivotGroup {
  k: string
  v: Vals
  ch: PivotChild[]
}

/** Tabla dinámica: grupos (U. de Negocio o ClienteProveedor) × cuentas, suma de saldo. */
export function pivot(rows: CrRow[], by: 'un' | 'cp', opts: { hideZero?: boolean; order?: 'az' | 'neto' } = {}): { groups: PivotGroup[]; total: Vals } {
  const gk = by
  const ck = by === 'un' ? 'cp' : 'un'
  const total = zero()
  const G = new Map<string, { k: string; v: Vals; ch: Map<string, PivotChild> }>()
  for (const r of rows) {
    let g = G.get(r[gk])
    if (!g) G.set(r[gk], (g = { k: r[gk], v: zero(), ch: new Map() }))
    let c = g.ch.get(r[ck])
    if (!c) g.ch.set(r[ck], (c = { k: r[ck], rut: by === 'un' ? r.rut : '', v: zero() }))
    for (const o of [total, g.v, c.v]) {
      o[r.cta] = (o[r.cta] || 0) + r.saldo
      o.t += r.saldo
    }
  }
  const nz = (v: Vals) => Math.abs(v.t) >= 1 || CR_CODES.some((a) => Math.abs(v[a]) >= 1)
  const sort = <T extends { k: string; v: Vals }>(a: T[]) => a.sort((x, y) => (opts.order === 'neto' ? y.v.t - x.v.t : x.k.localeCompare(y.k, 'es')))
  const groups = sort(
    [...G.values()].map((g) => ({ k: g.k, v: g.v, ch: sort([...g.ch.values()].filter((c) => !opts.hideZero || nz(c.v))) })).filter((g) => g.ch.length),
  )
  return { groups, total }
}

export const sumAccount = (rows: CrRow[], code: string) => rows.filter((r) => r.cta === code).reduce((s, r) => s + r.saldo, 0)
