/*
 * Lectura de Excel con SheetJS. Se lee con raw: true (sin cellDates) y las fechas seriales se
 * convierten con XLSX.SSF.parse_date_code, para evitar desfases de zona horaria. Se usan los
 * valores calculados guardados en cada celda (no se recalculan fórmulas).
 */
;(function (MDA) {
  const pad = (n) => String(n).padStart(2, '0')

  class ParseError extends Error {}

  const X = {
    ParseError,
    readWorkbook: (data) => XLSX.read(data instanceof Uint8Array ? data : new Uint8Array(data), { type: 'array' }),
    sheetGrid(wb, name) {
      const ws = wb.Sheets[name]
      return ws ? XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true }) : []
    },
    txt: (v) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim()),
    /** Número desde celda: acepta números y textos en formato chileno ($1.234.567,89). */
    num(v) {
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
    },
    hasValue(v) {
      if (v == null) return false
      if (typeof v === 'number') return isFinite(v)
      const s = String(v).trim()
      return s !== '' && s !== '-'
    },
    /** Serial de Excel o texto dd/mm/aaaa → aaaa-mm-dd */
    toIso(v) {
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
      return i ? i[1] + '-' + i[2].padStart(2, '0') + '-' + i[3].padStart(2, '0') : ''
    },
  }
  /** Encabezado normalizado: sin mayúsculas ni espacios extra. */
  X.normHeader = (s) => X.txt(s).toLowerCase()
  /** Normalización laxa (solo letras y números) para variantes de puntuación. */
  X.looseHeader = (s) =>
    X.txt(s)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9+]/g, '')

  function cellMatches(cell, name, loose) {
    if (!loose) return X.normHeader(cell) === X.normHeader(name)
    const a = X.looseHeader(cell)
    const b = X.looseHeader(name)
    return !!a && (a === b || a.startsWith(b))
  }

  /**
   * Busca, en las primeras 30 filas de cada hoja, la fila con todas las columnas requeridas y
   * devuelve las filas siguientes como objetos (claves = encabezado normalizado). Si no la
   * encuentra, lanza un ParseError que dice qué columnas faltan.
   */
  X.findTable = function (wb, required, opts = {}) {
    const { preferSheet, maxHeaderRow = 30, loose = false } = opts
    const names = [...wb.SheetNames].sort((a, b) => Number(!!(preferSheet && preferSheet.test(b))) - Number(!!(preferSheet && preferSheet.test(a))))
    let best = null
    for (const sheet of names) {
      const grid = X.sheetGrid(wb, sheet)
      for (let i = 0; i < Math.min(maxHeaderRow, grid.length); i++) {
        const r = grid[i]
        if (!r || !r.some((x) => x != null && x !== '')) continue
        const missing = required.filter((c) => !r.some((x) => cellMatches(x, c, loose)))
        if (!missing.length) {
          const headers = r.map((x) => X.txt(x))
          const keys = headers.map((h) => X.normHeader(h))
          const rows = grid.slice(i + 1).map((row) => {
            const o = {}
            keys.forEach((k, j) => {
              if (k && !(k in o)) o[k] = row ? (row[j] ?? null) : null
            })
            return o
          })
          return { sheet, headerRow: i, headers: headers.filter(Boolean), rows }
        }
        if (!best || missing.length < best.missing.length) best = { sheet, missing }
      }
    }
    const partial = best && best.missing.length < required.length
    throw new ParseError('No se encontraron las columnas esperadas. Faltan: ' + (partial ? best.missing : required).join(', ') + '.' + (partial ? ` (Revisé la hoja “${best.sheet}”.)` : ''))
  }

  /** Columna de una fila por su nombre (sin mayúsculas ni espacios extra). */
  X.col = (r, name) => r[X.normHeader(name)]

  MDA.X = X
})((window.MDA = window.MDA || {}))
