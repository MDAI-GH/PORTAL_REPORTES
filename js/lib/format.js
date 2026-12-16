/* Formatos numéricos y de fecha en español de Chile (es-CL). */
;(function (MDA) {
  const nf0 = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 })
  const nf2 = new Intl.NumberFormat('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  const MESL = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
  const pad = (n) => String(n).padStart(2, '0')

  const F = {
    MES,
    MESL,
    pad,
    /** Entero con separador de miles: 1.234.567 */
    int: (v) => nf0.format(Math.round(v || 0)),
    /** Pesos sin decimales: $1.234.567 · -$1.234 */
    money(v) {
      const r = Math.round(v || 0)
      return (r < 0 ? '-$' : '$') + nf0.format(Math.abs(r))
    },
    /** 1.234,56 */
    dec2: (v) => nf2.format(v || 0),
    /** UF 1.234,56 */
    uf: (v) => 'UF ' + nf2.format(v || 0),
    /** US$ 1.234 */
    usd(v) {
      const r = Math.round(v || 0)
      return (r < 0 ? '-' : '') + 'US$ ' + nf0.format(Math.abs(r))
    },
    pct(v, total) {
      if (!total) return '–'
      const p = (v / total) * 100
      if (p > 0 && p < 0.1) return '<0,1 %'
      return p.toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' %'
    },
    /** Variación porcentual (a − b) / |b| con signo. */
    varPct(a, b) {
      if (a == null || b == null || !b) return '–'
      const p = ((a - b) / Math.abs(b)) * 100
      if (Math.abs(p) < 0.05) return '0 %'
      return (p > 0 ? '+' : '') + p.toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' %'
    },
    /** aaaa-mm-dd → dd/mm/aaaa */
    fecha: (iso) => (iso && iso.length >= 10 ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''),
    todayIso(d = new Date()) {
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
    },
    /** Día (UTC) de una fecha ISO, para restar fechas sin desfases de zona horaria. */
    dayNumber(iso) {
      const [y, m, d] = iso.split('-').map(Number)
      return Date.UTC(y, m - 1, d) / 864e5
    },
    lastDayOfMonth(ym) {
      const [y, m] = ym.split('-').map(Number)
      return ym + '-' + pad(new Date(Date.UTC(y, m, 0)).getUTCDate())
    },
    /** aaaa-mm → nov-2026 */
    mesCorto: (ym) => (ym ? MES[+ym.slice(5, 7) - 1] + '-' + ym.slice(0, 4) : ''),
    /** aaaa-mm → Noviembre 2026 */
    mesLargo: (ym) => (ym ? MESL[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4) : ''),
    /** Fecha y hora de carga: 14-12-2026 12:36 */
    fechaHora(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      if (isNaN(d.getTime())) return String(ts)
      return pad(d.getDate()) + '-' + pad(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
    },
    /** Valores únicos no vacíos ordenados (es). */
    uniq: (a) => [...new Set(a.filter((x) => x !== '' && x != null))].sort((x, y) => String(x).localeCompare(String(y), 'es')),
    fold: (s) =>
      String(s ?? '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .trim(),
  }
  F.contains = (s, q) => !q || F.fold(s).includes(F.fold(q))
  F.rutContains = (s, q) => !q || String(s ?? '').replace(/[.\s]/g, '').toLowerCase().includes(String(q).replace(/[.\s]/g, '').toLowerCase())
  F.inRange = (iso, a, b) => (!a || (!!iso && iso >= a)) && (!b || (!!iso && iso <= b))
  MDA.F = F
})((window.MDA = window.MDA || {}))
