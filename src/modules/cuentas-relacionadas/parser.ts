import { col, findTable, num, ParseError, toIso, txt, type WorkBook } from '../../lib/excel'
import { int, money } from '../../lib/format'
import type { ParsedFile } from '../types'

/** Cuentas de empresas relacionadas (saldos en $). */
export const CR_ACCOUNTS: Record<string, string> = {
  '110712': 'Cuentas por Cobrar en $ (Por cobrar EERR)',
  '210502': 'Cuentas por Pagar en $ (Por pagar EERR $)',
  '210503': 'Cuentas por Pagar en UF (Por pagar EERR UF, saldos en $)',
}
export const CR_CODES = Object.keys(CR_ACCOUNTS)

/**
 * Documento de cuenta corriente. U. Negocio = a quien le deben; ClienteProveedor = quien debe.
 * Saldo según contabilidad: positivo por cobrar, negativo por pagar.
 */
export interface CrRow {
  cta: string
  un: string
  rut: string
  cp: string
  doc: string
  num: string
  fe: string
  fv: string
  debe: number
  haber: number
  saldo: number
  det: string
}

export const CR_REQUIRED = ['CuentaContable', 'RUT', 'ClienteProveedor', 'U. Negocio', 'Saldo']

/** Cuenta: valor más frecuente de CuentaContable o, si no se reconoce, el número en el nombre del archivo. */
export function detectAccount(rows: CrRow[], fileName: string): string {
  const cnt = new Map<string, number>()
  for (const r of rows) {
    const code = CR_CODES.find((c) => r.cta.replace(/\D/g, '').startsWith(c))
    if (code) cnt.set(code, (cnt.get(code) || 0) + 1)
  }
  const top = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0]
  if (top) return top[0]
  return fileName.match(/110712|210502|210503/)?.[0] || ''
}

export function parseCuentasRelacionadas(wb: WorkBook, fileName: string): ParsedFile<CrRow> {
  const t = findTable(wb, CR_REQUIRED, { preferSheet: /cuenta\s*corriente/i })
  const rows: CrRow[] = t.rows
    .filter((r) => txt(col(r, 'RUT')))
    .map((r) => ({
      cta: txt(col(r, 'CuentaContable')),
      un: txt(col(r, 'U. Negocio')) || txt(col(r, 'Empresa')),
      rut: txt(col(r, 'RUT')),
      cp: txt(col(r, 'ClienteProveedor')),
      doc: txt(col(r, 'Documento')),
      num: txt(col(r, 'NumDocumento')),
      fe: toIso(col(r, 'FechaEmision')),
      fv: toIso(col(r, 'FechaVencimiento')),
      debe: num(col(r, 'Debe')),
      haber: num(col(r, 'Haber')),
      saldo: num(col(r, 'Saldo')),
      det: txt(col(r, 'Detalle_1')),
    }))
  if (!rows.length) throw new ParseError('El archivo no tiene documentos (filas con RUT).')
  const account = detectAccount(rows, fileName)
  return {
    rows,
    account,
    resumen: `${int(rows.length)} documentos · saldo ${money(rows.reduce((s, r) => s + r.saldo, 0))}` + (account ? ` · cuenta ${account} detectada` : ' · no se detectó la cuenta'),
  }
}
