;(function (MDA) {
  const F = MDA.F
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

  /**
   * Fecha de corte deducida del nombre del archivo, o null:
   *  - `_14.12` → 14/12 del año actual (también `_14.12.2026` o `_14-12`)
   *  - `Noviembre_2026` → 30/11/2026
   * Las versiones tipo `V4.1` no son fechas: se exige `_`, espacio o `-` justo antes del número.
   */
  function corteDesdeNombre(fileName, today = new Date()) {
    const name = fileName.replace(/\.[a-z0-9]+$/i, '')
    const low = name.toLowerCase().replace('setiembre', 'septiembre')
    const mn = low.match(new RegExp(`(${MESES.join('|')})[\\s_.-]*(\\d{4})`))
    if (mn) return F.lastDayOfMonth(mn[2] + '-' + F.pad(MESES.indexOf(mn[1]) + 1))
    const fm = name.match(/(?:^|[_\s-])(\d{1,2})[.\-_](\d{1,2})(?:[.\-_](\d{4}|\d{2}))?(?!\d)/)
    if (fm) {
      const d = +fm[1]
      const m = +fm[2]
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        const y = fm[3] ? (fm[3].length === 2 ? '20' + fm[3] : fm[3]) : String(today.getFullYear())
        const dt = new Date(Date.UTC(+y, m - 1, d))
        if (dt.getUTCMonth() === m - 1) return y + '-' + F.pad(m) + '-' + F.pad(d)
      }
    }
    return null
  }

  MDA.corteDesdeNombre = corteDesdeNombre
  /** Fecha de corte propuesta: desde el nombre o, si no hay, hoy. */
  MDA.guessCorte = (fileName, today = new Date()) => corteDesdeNombre(fileName, today) || F.todayIso(today)
})((window.MDA = window.MDA || {}))
