/**
 * Lectura de Excel con SheetJS. Se lee con raw: true (sin cellDates) y las fechas
 * seriales se convierten con XLSX.SSF.parse_date_code para evitar desfases de zona horaria.
 * Se usan los valores calculados guardados en cada celda (no se recalculan fórmulas).
 */
import * as XLSX from 'xlsx'
import { pad } from './format'

export type WorkBook = XLSX.WorkBook
export type Cell = string | number | boolean | Date | null
export type Grid = Cell[][]

export function readWorkbook(data: ArrayBuffer | Uint8Array): WorkBook {
  return XLSX.read(data instanceof Uint8Array ? data : new Uint8Array(data), { type: 'array' })
}

export function sheetGrid(wb: WorkBook, name: string): Grid {
  const ws = wb.Sheets[name]
  if (!ws) return []
  return XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: null, blankrows: true })
}

/** Error de lectura con mensaje para el usuario. */
export class ParseError extends Error {}

export const txt = (v: unknown): string => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim())

/** Número desde celda: acepta números y textos en formato chileno ($1.234.567,89). */
export function num(v: unknown): number {
  if (typeof v === 'number') return isFinite(v) ? v : 0
  if (v == null || typeof v === 'boolean') return 0
  let s = String(v).replace(/[$\s]|UF|US/gi, '')
  if (!s) return 0
  const neg = /^\(.*\)$/.test(s)
  if (neg) s = s.slice(1, -1)
  if (/,/.test(s)) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  const n = Number(s)
  return isFinite(n) ? (neg ? -n : n) : 0
}

/** ¿La celda trae un número (no vacía)? */
export function hasValue(v: unknown): boolean {
  if (v == null) return false
  if (typeof v === 'number') return isFinite(v)
  const s = String(v).trim()
  return s !== '' && s !== '-'
}

/** Convierte serial de Excel o texto dd/mm/aaaa a aaaa-mm-dd. */
export function toIso(v: unknown): string {
  if (v == null || v === '') return ''
  if (v instanceof Date) return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate())
  if (typeof v === 'number') {
    if (v < 1 || v > 2958465) return ''
    const d = XLSX.SSF.parse_date_code(v)
    return d ? d.y + '-' + pad(d.m) + '-' + pad(d.d) : ''
  }
  const s = String(v).trim()
  const m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})/)
  if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0')
  const i = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (i) return i[1] + '-' + i[2].padStart(2, '0') + '-' + i[3].padStart(2, '0')
  return ''
}

/** Normaliza un encabezado: sin mayúsculas ni espacios extra. */
export const normHeader = (s: unknown): string => txt(s).toLowerCase()
/** Normalización más laxa (solo letras y números), para encabezados con variantes de puntuación. */
export const looseHeader = (s: unknown): string =>
  txt(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9+]/g, '')

export type Row = Record<string, unknown>

export interface Table {
  sheet: string
  headerRow: number
  /** Encabezados tal como vienen en el archivo (recortados). */
  headers: string[]
  /** Filas como objetos, con claves = encabezado normalizado (normHeader). */
  rows: Row[]
}

export interface FindTableOptions {
  /** Hojas a revisar primero. */
  preferSheet?: RegExp
  /** Filas a revisar para encontrar el encabezado. */
  maxHeaderRow?: number
  /** Coincidencia laxa (solo letras y números, y prefijo). */
  loose?: boolean
}

function cellMatches(cell: unknown, name: string, loose: boolean): boolean {
  if (!loose) return normHeader(cell) === normHeader(name)
  const a = looseHeader(cell)
  const b = looseHeader(name)
  return !!a && (a === b || a.startsWith(b))
}

/**
 * Busca, en las primeras 30 filas de cada hoja, la fila que contiene todas las columnas
 * requeridas y devuelve las filas siguientes como objetos. Si no la encuentra, lanza un
 * ParseError que dice qué columnas faltan.
 */
export function findTable(wb: WorkBook, required: string[], opts: FindTableOptions = {}): Table {
  const { preferSheet, maxHeaderRow = 30, loose = false } = opts
  const names = [...wb.SheetNames].sort((a, b) => Number(!!preferSheet?.test(b)) - Number(!!preferSheet?.test(a)))
  let best: { sheet: string; missing: string[] } | null = null
  for (const sheet of names) {
    const grid = sheetGrid(wb, sheet)
    for (let i = 0; i < Math.min(maxHeaderRow, grid.length); i++) {
      const r = grid[i]
      if (!r || !r.some((x) => x != null && x !== '')) continue
      const missing = required.filter((c) => !r.some((x) => cellMatches(x, c, loose)))
      if (!missing.length) {
        const headers = r.map((x) => txt(x))
        const keys = headers.map((h) => normHeader(h))
        const rows = grid.slice(i + 1).map((row) => {
          const o: Row = {}
          keys.forEach((k, j) => {
            if (k && !(k in o)) o[k] = row ? row[j] ?? null : null
          })
          return o
        })
        return { sheet, headerRow: i, headers: headers.filter(Boolean), rows }
      }
      if (!best || missing.length < best.missing.length) best = { sheet, missing }
    }
  }
  const falt = best && best.missing.length < required.length ? best.missing : required
  throw new ParseError(
    `No se encontraron las columnas esperadas. Faltan: ${falt.join(', ')}.` +
      (best && best.missing.length < required.length ? ` (Revisé la hoja “${best.sheet}”.)` : ''),
  )
}

/** Lee una columna de una fila por su nombre (sin mayúsculas ni espacios extra). */
export const col = (r: Row, name: string): unknown => r[normHeader(name)]
