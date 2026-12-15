import { col, findTable, num, ParseError, toIso, txt, type WorkBook } from '../../lib/excel'
import { int, money } from '../../lib/format'
import type { ParsedFile } from '../types'

/** Documento de la cuenta corriente de proveedores (Manager). Saldo negativo = deuda. */
export interface ProvRow {
  cta: string
  emp: string
  un: string
  rut: string
  prov: string
  doc: string
  num: string
  fe: string
  fv: string
  debe: number
  haber: number
  saldo: number
  cc: string
  det: string
  ref: string
}

export const PROV_REQUIRED = ['RUT', 'ClienteProveedor', 'Documento', 'NumDocumento', 'FechaEmision', 'FechaVencimiento', 'Debe', 'Haber', 'Saldo', 'Empresa']

export function parseProveedores(wb: WorkBook): ParsedFile<ProvRow> {
  const t = findTable(wb, PROV_REQUIRED, { preferSheet: /cuenta\s*corriente/i })
  const rows = t.rows
    .filter((r) => txt(col(r, 'RUT')))
    .map((r) => ({
      cta: txt(col(r, 'CuentaContable')),
      emp: txt(col(r, 'Empresa')) || txt(col(r, 'U. Negocio')),
      un: txt(col(r, 'U. Negocio')),
      rut: txt(col(r, 'RUT')),
      prov: txt(col(r, 'ClienteProveedor')),
      doc: txt(col(r, 'Documento')),
      num: txt(col(r, 'NumDocumento')),
      fe: toIso(col(r, 'FechaEmision')),
      fv: toIso(col(r, 'FechaVencimiento')),
      debe: num(col(r, 'Debe')),
      haber: num(col(r, 'Haber')),
      saldo: num(col(r, 'Saldo')),
      cc: txt(col(r, 'C.C.')),
      det: txt(col(r, 'Detalle_1')),
      ref: txt(col(r, 'Referencia')),
    }))
  if (!rows.length) throw new ParseError('El archivo no tiene documentos (filas con RUT).')
  const deuda = -rows.reduce((s, r) => s + r.saldo, 0)
  return { rows, resumen: `${int(rows.length)} documentos · deuda total ${money(deuda)}` }
}
