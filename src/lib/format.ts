/** Formatos numéricos y de fecha en español de Chile (es-CL). */

const nf0 = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 })
const nf2 = new Intl.NumberFormat('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const MESL = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** Entero con separador de miles: 1.234.567 */
export const int = (v: number | null | undefined): string => nf0.format(Math.round(v || 0))

/** Pesos sin decimales: $1.234.567 · -$1.234 */
export function money(v: number | null | undefined): string {
  const r = Math.round(v || 0)
  return (r < 0 ? '-$' : '$') + nf0.format(Math.abs(r))
}

/** Número con 2 decimales: 1.234,56 */
export const dec2 = (v: number | null | undefined): string => nf2.format(v || 0)

/** UF con 2 decimales: UF 1.234,56 */
export const uf = (v: number | null | undefined): string => 'UF ' + nf2.format(v || 0)

/** Dólares sin decimales: US$ 1.234 */
export function usd(v: number | null | undefined): string {
  const r = Math.round(v || 0)
  return (r < 0 ? '-' : '') + 'US$ ' + nf0.format(Math.abs(r))
}

/** Porcentaje con 1 decimal (12,3 %). Muy pequeños se muestran como <0,1 %. */
export function pct(v: number, total: number): string {
  if (!total) return '–'
  const p = (v / total) * 100
  if (p > 0 && p < 0.1) return '<0,1 %'
  return p.toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' %'
}

/** Variación porcentual (a − b) / |b| con signo. */
export function varPct(a: number | null, b: number | null): string {
  if (a == null || b == null || !b) return '–'
  const p = ((a - b) / Math.abs(b)) * 100
  if (Math.abs(p) < 0.05) return '0 %'
  return (p > 0 ? '+' : '') + p.toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' %'
}

export const pad = (n: number): string => String(n).padStart(2, '0')

/** aaaa-mm-dd → dd/mm/aaaa */
export const fecha = (iso: string | null | undefined): string =>
  iso && iso.length >= 10 ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''

export function todayIso(d = new Date()): string {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

/** Número de día (UTC) de una fecha ISO, para restar fechas sin desfases de zona horaria. */
export function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 864e5
}

/** Último día del mes aaaa-mm → aaaa-mm-dd */
export function lastDayOfMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return ym + '-' + pad(new Date(Date.UTC(y, m, 0)).getUTCDate())
}

/** aaaa-mm → nov-2026 */
export const mesCorto = (ym: string | null | undefined): string => (ym ? MES[+ym.slice(5, 7) - 1] + '-' + ym.slice(0, 4) : '')
/** aaaa-mm → Noviembre 2026 */
export const mesLargo = (ym: string | null | undefined): string => (ym ? MESL[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4) : '')

/** Fecha y hora de carga: 14-12-2026 12:36 */
export function fechaHora(isoTs: string | null | undefined): string {
  if (!isoTs) return ''
  const d = new Date(isoTs)
  if (isNaN(d.getTime())) return isoTs
  return pad(d.getDate()) + '-' + pad(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}

/** Valores únicos no vacíos ordenados alfabéticamente (es). */
export function uniq<T extends string | number>(a: Array<T | null | undefined | ''>): T[] {
  return [...new Set(a.filter((x): x is T => x !== '' && x != null))].sort((x, y) => String(x).localeCompare(String(y), 'es'))
}

/** Compara textos sin mayúsculas ni acentos. */
export const fold = (s: unknown): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()

export const contains = (s: unknown, q: string | undefined): boolean => !q || fold(s).includes(fold(q))
export const rutContains = (s: unknown, q: string | undefined): boolean =>
  !q || String(s ?? '').replace(/[.\s]/g, '').toLowerCase().includes(q.replace(/[.\s]/g, '').toLowerCase())
export const inRange = (iso: string | null | undefined, a?: string, b?: string): boolean =>
  (!a || (!!iso && iso >= a)) && (!b || (!!iso && iso <= b))
