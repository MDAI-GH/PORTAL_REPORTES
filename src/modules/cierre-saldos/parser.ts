import { num, ParseError, sheetGrid, toIso, txt, type Cell, type WorkBook } from '../../lib/excel'
import { mesCorto, mesLargo, uniq } from '../../lib/format'
import type { ParsedFile } from '../types'

/** Saldo de una cuenta corriente al cierre de un mes (formato largo). */
export interface CsRow {
  /** aaaa-mm */
  mes: string
  g: 'Gestora' | 'Inmobiliaria' | string
  rut: string
  emp: string
  ent: string
  ban: string
  cta: string
  saldo: number
  /** Último mes del archivo de origen (para resolver qué archivo prevalece). */
  fc: string
}

export interface Indicadores {
  [mes: string]: { uf: number | null; usd: number | null }
}

/** Banco normalizado: sin sufijos “1”, “2”, “USD”; Itau → Itaú; Banco Chile → Banco de Chile. */
export function bancoNormalizado(ent: string): string {
  let x = txt(ent)
  for (let i = 0; i < 3; i++) x = x.replace(/\s+(USD|\d+)$/i, '').trim()
  if (/ita[uú]/i.test(x)) x = 'Banco Itaú'
  if (/^(banco\s+)?chile$/i.test(x)) x = 'Banco de Chile'
  if (/^bco\.?\s+/i.test(x)) x = x.replace(/^bco\.?\s+/i, 'Banco ')
  return x
}

export const accountKey = (r: Pick<CsRow, 'rut' | 'ent' | 'cta'>) => r.rut + '|' + r.ent + '|' + r.cta

const ymOf = (v: Cell): string => {
  if (typeof v === 'number') return v > 30000 && v < 80000 && Number.isInteger(v) ? toIso(v).slice(0, 7) : ''
  if (v instanceof Date) return toIso(v).slice(0, 7)
  return /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$|^\d{4}-\d{2}-\d{2}/.test(txt(v)) ? toIso(v).slice(0, 7) : ''
}

/** Título de sección: una sola celda con texto “Bancos …” (no una fila de datos como “Banco Santander 1”). */
function sectionTitle(cells: string[]): string | null {
  const filled = cells.filter(Boolean)
  if (filled.length !== 1) return null
  const t = filled[0]
  if (!/^bancos\s/i.test(t) && !/gestora|inmobiliaria/i.test(t)) return null
  if (/\s(\d+|usd)$/i.test(t)) return null
  return /gestora/i.test(t) ? 'Gestora' : /inmobiliaria/i.test(t) ? 'Inmobiliaria' : t.replace(/^bancos?\s+/i, '')
}

/** Serie diaria (fecha, valor) de una hoja; toma el último valor de cada mes. */
export function cierrePorMes(grid: Cell[][]): Map<string, number> {
  const pts: Array<[string, number]> = []
  for (const r of grid) {
    if (!r) continue
    const i = r.findIndex((x) => (typeof x === 'number' && Number.isInteger(x) && x > 30000 && x < 80000) || (typeof x === 'string' && /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(x.trim())))
    if (i < 0) continue
    const d = toIso(r[i])
    const v = r.slice(i + 1).find((x) => typeof x === 'number' || (typeof x === 'string' && /\d/.test(x)))
    const n = v == null ? 0 : num(v)
    if (d && n > 0) pts.push([d, n])
  }
  pts.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  const out = new Map<string, number>()
  for (const [d, v] of pts) out.set(d.slice(0, 7), v)
  return out
}

export function parseCierre(wb: WorkBook, fileName = ''): ParsedFile<CsRow> & { ind: Indicadores; fc: string } {
  const sn = wb.SheetNames.find((n) => /cierre\s*mensual\s*saldos/i.test(n)) || wb.SheetNames.find((n) => /cierre\s*mensual/i.test(n))
  if (!sn) throw new ParseError((fileName ? fileName + ': ' : '') + 'no se encontró la hoja “Cierre Mensual Saldos”.')
  const grid = sheetGrid(wb, sn)
  const rows: Omit<CsRow, 'fc'>[] = []
  let grp = ''
  let hdr: { rut: number; emp: number; ent: number; cta: number; months: Array<[number, string]> } | null = null
  for (const r of grid) {
    if (!r) continue
    const cells = r.map((x) => txt(x))
    const title = sectionTitle(cells)
    if (title) {
      grp = title
      hdr = null
      continue
    }
    const up = cells.map((x) => x.toUpperCase())
    const iR = up.indexOf('RUT')
    if (iR >= 0 && up.includes('EMPRESA')) {
      const months: Array<[number, string]> = []
      r.forEach((x, i) => {
        const m = ymOf(x)
        if (m) months.push([i, m])
      })
      hdr = { rut: iR, emp: up.indexOf('EMPRESA'), ent: up.findIndex((x) => x.startsWith('ENTIDAD')), cta: up.findIndex((x) => x.startsWith('CUENTA')), months }
      continue
    }
    if (!hdr) continue
    const rut = cells[hdr.rut]
    if (!rut || !/\d/.test(rut)) {
      if (/^totales?$/i.test(cells.find(Boolean) || '')) hdr = null
      continue
    }
    const ent = hdr.ent >= 0 ? cells[hdr.ent] : ''
    for (const [i, mes] of hdr.months) {
      const v = r[i]
      // celda vacía = la cuenta no existía ese mes (no es cero)
      if (v == null || (typeof v === 'string' && (!v.trim() || v.trim() === '-'))) continue
      rows.push({
        mes,
        g: grp || 'Sin grupo',
        rut,
        emp: cells[hdr.emp].toUpperCase(),
        ent,
        ban: bancoNormalizado(ent),
        cta: (hdr.cta >= 0 ? cells[hdr.cta] : '') || 'Sin N°',
        saldo: num(v),
      })
    }
  }
  if (!rows.length) throw new ParseError((fileName ? fileName + ': ' : '') + 'la hoja de cierre no tiene saldos.')
  const fc = rows.reduce((x, r) => (r.mes > x ? r.mes : x), '')
  const meses = uniq(rows.map((r) => r.mes))
  // UF (diaria) y dólar observado (días hábiles): último valor de cada mes
  const ufS = wb.SheetNames.find((n) => /^\s*uf\s*$/i.test(n))
  const usS = wb.SheetNames.find((n) => /d[oó]lar/i.test(n))
  const ufM = ufS ? cierrePorMes(sheetGrid(wb, ufS)) : new Map()
  const usM = usS ? cierrePorMes(sheetGrid(wb, usS)) : new Map()
  const ind: Indicadores = {}
  for (const m of meses) if (ufM.has(m) || usM.has(m)) ind[m] = { uf: ufM.get(m) ?? null, usd: usM.get(m) ?? null }
  const nCtas = new Set(rows.filter((r) => r.mes === fc).map(accountKey)).size
  return {
    rows: rows.map((r) => ({ ...r, fc })),
    ind,
    fc,
    corteSugerido: fc,
    extra: { ind },
    resumen: `${meses.length} meses (${mesCorto(meses[0])} a ${mesCorto(fc)}) · ${nCtas} cuentas al cierre de ${mesLargo(fc)}`,
  }
}

/**
 * Histórico acumulativo. Clave = RUT + entidad + cuenta + mes. Si un mes ya existe, prevalece
 * el archivo cuyo último mes es más reciente (a igualdad, el que se está cargando): ese mes se
 * toma completo desde ese archivo.
 */
export function mergeHistorico(old: CsRow[], add: CsRow[]): CsRow[] {
  const all = [...old.map((r) => ({ r, nuevo: false })), ...add.map((r) => ({ r, nuevo: true }))]
  const win = new Map<string, { fc: string; nuevo: boolean }>()
  for (const { r, nuevo } of all) {
    const w = win.get(r.mes)
    if (!w || r.fc > w.fc || (r.fc === w.fc && nuevo && !w.nuevo)) win.set(r.mes, { fc: r.fc, nuevo })
  }
  const seen = new Set<string>()
  const out: CsRow[] = []
  for (const { r, nuevo } of all) {
    const w = win.get(r.mes)!
    if (r.fc !== w.fc || nuevo !== w.nuevo) continue
    const k = accountKey(r) + '|' + r.mes
    if (seen.has(k)) continue
    seen.add(k)
    out.push(r)
  }
  return out.sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : 0))
}
