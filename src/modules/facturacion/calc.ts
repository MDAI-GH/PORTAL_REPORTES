import type { FcRow } from './parser'

export interface FcState {
  /** ESTADO (del archivo o deducido) */
  es: string
  /** ESTADO 2: Vencida / Por vencer, con la fecha de corte */
  es2: string
  /** ESTADO DE PAGO */
  ep: string
}

const n = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0)
const canon = (s: string) => {
  const l = s.trim().toLowerCase()
  if (l === 'cobrado') return 'Cobrado'
  if (l === 'por cobrar') return 'Por cobrar'
  if (l === 'cobrado parcial') return 'Cobrado parcial'
  return s.trim()
}

/** Estados recalculados con la fecha de corte (en el Excel se usa HOY()). */
export function fcState(r: FcRow, corte: string): FcState {
  let es = canon(String(r.es || ''))
  if (!es) {
    const cob = n(r.mcr)
    const dif = n(r.dif)
    const p2 = n(r.mp2)
    es = cob !== 0 && (p2 !== 0 || dif === 0) ? 'Cobrado' : cob !== 0 && dif !== 0 && p2 === 0 ? 'Cobrado parcial' : 'Por cobrar'
  }
  const es2 = r.fv && String(r.fv) < corte ? 'Vencida' : 'Por vencer'
  const e = es.toLowerCase()
  const venc = es2 === 'Vencida'
  const ep =
    e === 'por cobrar' && venc
      ? 'Por cobrar vencida'
      : e === 'cobrado parcial' && venc
        ? 'Cobrado parcial vencida'
        : e === 'cobrado'
          ? 'Cobrado'
          : e === 'por cobrar'
            ? 'Por cobrar por vencer'
            : e === 'cobrado parcial'
              ? 'Cobrado parcial'
              : ''
  return { es, es2, ep }
}

/** Fila con estados recalculados. */
export type FcCalc = FcRow & FcState
export const withState = (rows: FcRow[], corte: string): FcCalc[] => rows.map((r) => ({ ...r, ...fcState(r, corte) }))

const filled = (v: unknown) => v != null && v !== '' && v !== 0 && v !== '0'

export interface FcTot {
  n: number
  c: number
  cb: number
  cb$: number
  ve: number
  ve$: number
  pv: number
  ot: number
  nv: number
  nv$: number
  fa: number
  fa$: number
  /** UF con nota de venta y sin factura */
  nvsf: number
}

/**
 * Definiciones (equivalentes a las tablas dinámicas del Excel):
 * Contrato = Σ VALOR CUOTA · Cobrado = ESTADO “Cobrado” (UF cuota; $ = MONTO PAGADO O+P)
 * Vencido = ESTADO DE PAGO “Por cobrar vencida” (UF; $ = MONTO A COBRAR)
 * Notas de venta = NOTA DE VENTA no vacía · Facturado = FACTURADO no vacío.
 */
export function totals(rows: FcCalc[]): FcTot {
  const o: FcTot = { n: 0, c: 0, cb: 0, cb$: 0, ve: 0, ve$: 0, pv: 0, ot: 0, nv: 0, nv$: 0, fa: 0, fa$: 0, nvsf: 0 }
  for (const r of rows) {
    const v = n(r.vc)
    const mac = n(r.mac)
    o.n++
    o.c += v
    if (r.es === 'Cobrado') {
      o.cb += v
      o.cb$ += n(r.mpt)
    } else if (r.ep === 'Por cobrar vencida') {
      o.ve += v
      o.ve$ += mac
    } else if (r.ep === 'Por cobrar por vencer') o.pv += v
    else o.ot += v
    if (filled(r.nv)) {
      o.nv += v
      o.nv$ += mac
    }
    if (filled(r.fa)) {
      o.fa += v
      o.fa$ += mac
    } else if (filled(r.nv)) o.nvsf += v
  }
  return o
}

export function groupTotals(rows: FcCalc[], key: (r: FcCalc) => string): Array<{ k: string } & FcTot> {
  const m = new Map<string, FcCalc[]>()
  for (const r of rows) {
    const k = key(r)
    m.set(k, [...(m.get(k) || []), r])
  }
  return [...m.entries()].map(([k, rs]) => ({ k, ...totals(rs) })).sort((a, b) => b.c - a.c)
}
