import { readWorkbook } from './excel'
import { corteDesdeNombre, guessCorte } from './fechaCorte'
import { lastDayOfMonth } from './format'
import type { ModuleDef, ModuleMeta, ParsedFile } from '../modules/types'

export interface PendingItem {
  name: string
  parsed: ParsedFile<unknown>
}
export interface Pending {
  modId: string
  items: PendingItem[]
  corte: string
}

export const isExcel = (f: File) => /\.(xlsx|xlsm|xls)$/i.test(f.name)

/** Lee y valida los archivos; devuelve lo necesario para el diálogo. */
export async function readFiles(mod: ModuleDef, files: File[]): Promise<Pending> {
  const list = mod.upload === 'single' ? files.slice(0, 1) : files
  const items: PendingItem[] = []
  for (const f of list) {
    const wb = readWorkbook(await f.arrayBuffer())
    try {
      items.push({ name: f.name, parsed: mod.parse(wb, f.name) as ParsedFile<unknown> })
    } catch (e) {
      throw new Error((list.length > 1 ? f.name + ': ' : '') + (e instanceof Error ? e.message : String(e)))
    }
  }
  let corte = guessCorte(list[0].name)
  if (mod.upload === 'history') {
    // histórico: último mes del archivo más reciente
    const sug = items.map((i) => i.parsed.corteSugerido).filter(Boolean).sort().pop()
    const named = list.length === 1 && corteDesdeNombre(list[0].name) !== null
    if (sug && !named) corte = sug.length === 7 ? lastDayOfMonth(sug) : sug
  }
  return { modId: mod.id, items, corte }
}

/** Construye filas y metadata a guardar. */
export function buildDataset(
  mod: ModuleDef,
  p: Pending,
  ctx: { corte: string; usuario: string; prev: { rows: unknown[]; meta: ModuleMeta } | null; accounts?: string[] },
): { rows: unknown[]; meta: ModuleMeta } {
  const cargado = new Date().toISOString()
  const files = p.items.map((i) => i.name)
  let rows: unknown[]
  if (mod.upload === 'accounts') {
    const accs = ctx.accounts || []
    const set = new Set(accs)
    const keep = (ctx.prev?.rows || []).filter((r) => !set.has(mod.accountOf!(r)))
    rows = keep.concat(p.items.flatMap((it, i) => it.parsed.rows.map((r) => mod.withAccount!(r, accs[i]))))
  } else if (mod.upload === 'history') {
    rows = mod.merge!(ctx.prev?.rows || [], p.items.flatMap((i) => i.parsed.rows))
  } else {
    rows = p.items[0].parsed.rows
  }
  const extra = mod.extraMeta?.(rows, p.items.map((i) => i.parsed), { prev: ctx.prev?.meta || null, corte: ctx.corte, cargado, accounts: ctx.accounts, files })
  const meta: ModuleMeta = { corte: ctx.corte, archivo: files.join(', '), cargado, usuario: ctx.usuario, n: rows.length, version: Date.now(), ...(extra ? { extra } : {}) }
  return { rows, meta }
}
