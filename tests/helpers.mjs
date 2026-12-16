/*
 * Carga los scripts del portal (los mismos que usa index.html) en un contexto aislado de Node,
 * sin navegador ni dependencias: `node --test tests/`.
 */
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const MUESTRAS = path.join(ROOT, 'muestras')

const SCRIPTS = [
  'js/vendor/xlsx.full.min.js',
  'js/lib/format.js',
  'js/lib/excel.js',
  'js/lib/fecha-corte.js',
  'js/ui.js',
  'js/upload.js',
  'js/base-view.js',
  'js/proyectos.js',
  'js/charts.js',
  'js/modules/proveedores.js',
  'js/modules/pagos.js',
  'js/modules/cuentas-relacionadas.js',
  'js/modules/facturacion.js',
  'js/modules/cierre-saldos.js',
  'js/modules/balance.js',
  'js/modules/ventas.js',
  'js/modules/garantias.js',
]

const ctx = { console, setTimeout, clearTimeout, TextDecoder, TextEncoder, Uint8Array, ArrayBuffer }
ctx.window = ctx
ctx.self = ctx
vm.createContext(ctx)
for (const f of SCRIPTS) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f })

/** Namespace del portal (MDA) y SheetJS dentro del contexto. */
export const MDA = ctx.MDA
export const XLSX = ctx.XLSX
export const mod = (id) => MDA.MODS[id]

/** Copia simple (para comparar objetos creados dentro del contexto). */
export const plain = (x) => JSON.parse(JSON.stringify(x))

/** Ruta del archivo de ejemplo, o null si no está en muestras/. */
export function sample(name) {
  const p = path.join(MUESTRAS, name)
  return fs.existsSync(p) ? p : null
}
export const loadSample = (name) => MDA.X.readWorkbook(new ctx.Uint8Array(fs.readFileSync(path.join(MUESTRAS, name))))

/** Libro sintético a partir de hojas en forma de matriz (ida y vuelta por xlsx, como un archivo real). */
export function book(sheets) {
  const wb = XLSX.utils.book_new()
  for (const [n, aoa] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n)
  return MDA.X.readWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }))
}

export const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d
