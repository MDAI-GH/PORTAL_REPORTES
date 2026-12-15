import { col, findTable, hasValue, num, ParseError, toIso, txt, type WorkBook } from '../../lib/excel'
import { int, money } from '../../lib/format'
import type { ParsedFile } from '../types'

export interface PagoRow {
  emp: string
  remp: string
  fir: string
  prov: string
  rprov: string
  num: string
  monto: number
  /** Fecha de pago aaaa-mm-dd */
  fp: string
  glosa: string
  est: string
  com: string
  ufv: number
  uf: number
}

export const PAGOS_REQUIRED = ['EMPRESA', 'RUT EMPRESA', 'PROVEEDOR', 'MONTO A PAGAR', 'FECHA PAGO', 'GLOSA', 'ESTADO']

/** Estados conocidos; otros (ANULADO, PROVISION, NOMINA, BOTON PAGO…) van a “Otros estados”. */
export const estadoGrupo = (e: string): 'PAGADO' | 'PENDIENTE' | 'OTROS' => (e === 'PAGADO' ? 'PAGADO' : e === 'PENDIENTE' ? 'PENDIENTE' : 'OTROS')

export function parsePagos(wb: WorkBook): ParsedFile<PagoRow> {
  const t = findTable(wb, PAGOS_REQUIRED, { preferSheet: /informe\s*pago/i })
  const rows: PagoRow[] = t.rows
    .filter((r) => txt(col(r, 'EMPRESA')) && txt(col(r, 'RUT EMPRESA')))
    .map((r) => {
      const monto = num(col(r, 'MONTO A PAGAR'))
      const ufv = num(col(r, 'UF FECHA'))
      const mu = col(r, 'MONTO UF')
      const uf = hasValue(mu) ? num(mu) : ufv ? monto / ufv : 0
      return {
        emp: txt(col(r, 'EMPRESA')),
        remp: txt(col(r, 'RUT EMPRESA')),
        fir: txt(col(r, 'FIRMAS')),
        prov: txt(col(r, 'PROVEEDOR')),
        rprov: txt(col(r, 'RUT PROVEEDOR')).replace(/^-$/, ''),
        num: txt(col(r, 'N° DOCUMENTO')).replace(/^-$/, ''),
        monto,
        fp: toIso(col(r, 'FECHA PAGO')),
        glosa: txt(col(r, 'GLOSA')).toUpperCase(),
        est: txt(col(r, 'ESTADO')).toUpperCase() || 'SIN ESTADO',
        com: txt(col(r, 'COMENTARIO')),
        ufv,
        uf: Math.round(uf * 1e4) / 1e4,
      }
    })
  if (!rows.length) throw new ParseError('La hoja “Informe Pago” no tiene registros.')
  unificarEmpresas(rows)
  const pag = rows.filter((r) => r.est === 'PAGADO').reduce((s, r) => s + r.monto, 0)
  const pen = rows.filter((r) => r.est === 'PENDIENTE')
  const total = rows.reduce((s, r) => s + r.monto, 0)
  return {
    rows,
    resumen: `${int(rows.length)} registros · total ${money(total)} · pagado ${money(pag)} · ${pen.length} pendientes por ${money(pen.reduce((s, r) => s + r.monto, 0))}`,
  }
}

/** Una misma empresa aparece con distinta escritura: se agrupa por RUT y se usa el nombre más frecuente. */
export function unificarEmpresas(rows: PagoRow[]) {
  const cnt = new Map<string, Map<string, number>>()
  for (const r of rows) {
    const c = cnt.get(r.remp) || new Map<string, number>()
    c.set(r.emp, (c.get(r.emp) || 0) + 1)
    cnt.set(r.remp, c)
  }
  const nm = new Map<string, string>()
  for (const [k, c] of cnt) nm.set(k, [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0])
  for (const r of rows) r.emp = nm.get(r.remp)!
}
