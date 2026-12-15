import { findTable, looseHeader, num, ParseError, toIso, txt, type Row, type WorkBook } from '../../lib/excel'
import { dec2, int, uniq } from '../../lib/format'
import { projName } from '../../config/proyectos'
import type { ParsedFile } from '../types'

type Kind = 'text' | 'int' | 'uf' | 'clp' | 'date'
/** Las 32 columnas de la hoja “Base” (Tabla1), con los mismos nombres del Excel. */
export const FC_COLS: Array<[key: string, header: string, kind: Kind]> = [
  ['cu', 'CUOTAS', 'int'],
  ['pr', 'PROYECTO', 'text'],
  ['pc', 'PARTIDA CONTRATO', 'text'],
  ['tc', 'TIPO DE CONTRATO', 'text'],
  ['ge', 'GERENCIA (Centro de Costo)', 'text'],
  ['ar', 'AREA (Concepto 4)', 'text'],
  ['vc', 'VALOR CUOTA', 'uf'],
  ['vuf', 'Valor UF', 'uf'],
  ['mac', 'MONTO A COBRAR', 'clp'],
  ['ti', 'TIPO IMPTO', 'text'],
  ['em', 'EMPRESA', 'text'],
  ['fv', 'FECHA VENCIMIENTO', 'date'],
  ['mcr', 'MONTO COBRADO REAL', 'clp'],
  ['dif', 'DIFERENCIA', 'clp'],
  ['fp', 'FECHA PAGO', 'date'],
  ['mp2', 'MONTO REAL PAGADO 2', 'clp'],
  ['dif2', 'DIFERENCIA2', 'clp'],
  ['fp2', 'FECHA PAGO2', 'date'],
  ['mpt', 'MONTO PAGADO O+P', 'clp'],
  ['es', 'ESTADO', 'text'],
  ['es2', 'ESTADO 2', 'text'],
  ['ep', 'ESTADODE PAGO', 'text'],
  ['nv', 'NOTA DE VENTA', 'int'],
  ['fnv', 'F.EMISION NV', 'date'],
  ['fa', 'FACTURADO', 'int'],
  ['ffa', 'F.EMISION F', 'date'],
  ['an', 'AÑO', 'int'],
  ['me', 'MES', 'int'],
  ['ec', 'ESTADO CONTABILIDAD', 'text'],
  ['mco', 'MONTO CONCILIADO', 'clp'],
  ['spc', 'SALDO POR CONCILIAR', 'clp'],
  ['fco', 'FECHA CONCILIACION', 'date'],
]

export interface FcRow {
  [k: string]: string | number | null
}

export const FC_REQUIRED = ['CUOTAS', 'PROYECTO', 'VALOR CUOTA', 'FECHA VENCIMIENTO', 'ESTADO']

/** Asocia cada columna esperada con el encabezado real (exacta primero, luego por prefijo). */
export function mapColumns(headers: string[]): Map<string, string> {
  const used = new Set<string>()
  const out = new Map<string, string>()
  const L = headers.map((h) => [h, looseHeader(h)] as const)
  for (const [k, h] of FC_COLS) {
    const e = L.find(([, l]) => l === looseHeader(h))
    if (e) {
      out.set(k, e[0])
      used.add(e[0])
    }
  }
  for (const [k, h] of FC_COLS) {
    if (out.has(k)) continue
    const lh = looseHeader(h)
    const e = L.find(([o, l]) => !used.has(o) && (l.startsWith(lh) || lh.startsWith(l)))
    if (e) {
      out.set(k, e[0])
      used.add(e[0])
    }
  }
  return out
}

/** Lee la hoja “Base” con los valores calculados guardados en cada celda. */
export function parseFacturacion(wb: WorkBook): ParsedFile<FcRow> {
  const t = findTable(wb, FC_REQUIRED, { preferSheet: /^base$/i, loose: true })
  const map = mapColumns(t.headers)
  const get = (r: Row, h: string | undefined) => (h ? r[h.toLowerCase().replace(/\s+/g, ' ')] : null)
  const rows: FcRow[] = t.rows
    .filter((r) => txt(get(r, map.get('pr'))))
    .map((r) => {
      const o: FcRow = {}
      for (const [k, , kind] of FC_COLS) {
        const v = get(r, map.get(k))
        if (kind === 'date') o[k] = toIso(v) || null
        else if (kind === 'text') o[k] = txt(v)
        else if (kind === 'int') o[k] = v == null || v === '' ? null : typeof v === 'number' ? v : txt(v)
        else o[k] = v == null || v === '' ? null : num(v)
      }
      o.pr = String(o.pr).toUpperCase()
      return o
    })
  if (!rows.length) throw new ParseError('La hoja Base no tiene cuotas (filas con PROYECTO).')
  const uf = rows.reduce((s, r) => s + ((r.vc as number) || 0), 0)
  const headers = Object.fromEntries(FC_COLS.map(([k, h]) => [k, map.get(k) || h]))
  return {
    rows,
    resumen: `${int(rows.length)} cuotas · contrato total UF ${dec2(uf)} · ${uniq(rows.map((r) => String(r.pr))).map(projName).join(', ')}`,
    extra: { columnas: headers },
  }
}
