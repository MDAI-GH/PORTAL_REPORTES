import { lastDayOfMonth, pad, todayIso } from './format'

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/**
 * Propone la fecha de corte desde el nombre del archivo:
 *  - `_14.12` → 14/12 del año actual (también `_14.12.2026` o `_14-12`)
 *  - `Noviembre_2026` → 30/11/2026
 *  - si no hay, hoy.
 * Las versiones tipo `V4.1` no son fechas: se exige `_`, espacio o `-` justo antes del número.
 */
export function guessCorte(fileName: string, today = new Date()): string {
  return corteDesdeNombre(fileName, today) ?? todayIso(today)
}

/** Fecha de corte deducida del nombre, o null si el nombre no la trae. */
export function corteDesdeNombre(fileName: string, today = new Date()): string | null {
  const name = fileName.replace(/\.[a-z0-9]+$/i, '')
  const low = name.toLowerCase().replace('setiembre', 'septiembre')
  const mn = low.match(new RegExp(`(${MESES.join('|')})[\\s_.-]*(\\d{4})`))
  if (mn) return lastDayOfMonth(mn[2] + '-' + pad(MESES.indexOf(mn[1]) + 1))
  const fm = name.match(/(?:^|[_\s-])(\d{1,2})[.\-_](\d{1,2})(?:[.\-_](\d{4}|\d{2}))?(?!\d)/)
  if (fm) {
    const d = +fm[1]
    const m = +fm[2]
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const y = fm[3] ? (fm[3].length === 2 ? '20' + fm[3] : fm[3]) : String(today.getFullYear())
      const iso = y + '-' + pad(m) + '-' + pad(d)
      // descarta fechas imposibles (31/02)
      const [yy, mm, dd] = iso.split('-').map(Number)
      const dt = new Date(Date.UTC(yy, mm - 1, dd))
      if (dt.getUTCMonth() === mm - 1) return iso
    }
  }
  return null
}
