import fs from 'node:fs'
import path from 'node:path'
import * as XLSX from 'xlsx'
import { readWorkbook, type WorkBook } from '../src/lib/excel'

export const MUESTRAS = path.resolve(__dirname, '../muestras')

/** Ruta del archivo de ejemplo, o null si no está en muestras/. */
export function sample(name: string): string | null {
  const p = path.join(MUESTRAS, name)
  return fs.existsSync(p) ? p : null
}

export function loadSample(name: string): WorkBook {
  return readWorkbook(fs.readFileSync(path.join(MUESTRAS, name)))
}

/** Libro sintético a partir de hojas en forma de matriz. */
export function book(sheets: Record<string, unknown[][]>): WorkBook {
  const wb = XLSX.utils.book_new()
  for (const [n, aoa] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n)
  // ida y vuelta por xlsx para leer igual que un archivo real
  return readWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }))
}

export const round = (v: number, d = 0) => Math.round(v * 10 ** d) / 10 ** d
