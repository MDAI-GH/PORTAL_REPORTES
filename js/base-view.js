/*
 * Pestaña "Base de datos": filtros, conteo, "Copiar a Excel", tabla con encabezado fijo,
 * orden por columna y páginas de 100 filas. Se arma con la definición `base` de cada módulo:
 *   { filters, prep?, match, columns, count, minWidth, defaultSort }
 * Atributos de eventos (los conecta js/app.js): data-bf (filtro), data-sort, data-page,
 * data-base="clear" y data-base="copy".
 */
;(function (MDA) {
  const { U, F } = MDA
  const { esc } = U
  const PAGE = 100
  const baseKey = (id) => 'base:' + id

  const cellValue = (c, r) => (c.value ? c.value(r) : r[c.key])

  function copyText(v, key) {
    if (v == null) return ''
    if (typeof v === 'number') return String(Math.round(v * 10000) / 10000).replace('.', ',')
    const s = String(v)
    if (/^(f|fecha)/i.test(key) && /^\d{4}-\d{2}-\d{2}$/.test(s)) return F.fecha(s)
    return s.replace(/[\t\r\n]+/g, ' ')
  }

  const state = (mod) => U.persisted(baseKey(mod.id), () => ({ f: {}, sort: { ...mod.base.defaultSort }, page: 0 }))
  const prepared = (mod, data) => U.memo(data, 'base-prep', () => (mod.base.prep ? mod.base.prep(data.rows, data.meta) : data.rows))

  function sortedRows(mod, data) {
    const B = mod.base
    const st = state(mod)
    const filtered = prepared(mod, data).filter((r) => B.match(r, st.f))
    const c = B.columns.find((x) => x.key === st.sort.key)
    if (!c) return filtered
    const val = (r) => {
      const v = cellValue(c, r)
      if (c.num) return v == null || v === '' ? -Infinity : Number(v) || 0
      return v == null ? '' : String(v)
    }
    const d = st.sort.dir
    return filtered
      .map((r) => [val(r), r])
      .sort((a, b) => {
        const x = a[0]
        const y = b[0]
        if (typeof x === 'number' && typeof y === 'number') return (x === y ? 0 : x < y ? -1 : 1) * d
        return String(x).localeCompare(String(y), 'es', { numeric: true }) * d
      })
      .map((p) => p[1])
  }

  function filterHtml(mod, data, x) {
    const st = state(mod)
    const v = st.f[x.name] || ''
    const id = `f-${mod.id}-${x.name}`
    const wrap = (ctl) => `<label class="field"${x.flex ? ` style="flex:${esc(x.flex)}"` : ''} for="${id}">${esc(x.label)}${ctl}</label>`
    const rows = prepared(mod, data)
    if (x.type === 'select') {
      const opts = U.memo(data, 'bopt:' + x.name, () => x.options(rows))
      return wrap(
        `<select id="${id}" data-bf="${esc(x.name)}"><option value="">Todos</option>${opts
          .map(([val, lab]) => `<option value="${esc(val)}"${String(val) === v ? ' selected' : ''}>${esc(lab)}</option>`)
          .join('')}</select>`,
      )
    }
    if (x.type === 'choice') {
      const cur = v || x.choices[0][0]
      return wrap(`<select id="${id}" data-bf="${esc(x.name)}">${x.choices.map(([val, lab]) => `<option value="${esc(val)}"${val === cur ? ' selected' : ''}>${esc(lab)}</option>`).join('')}</select>`)
    }
    if (x.type === 'date' || x.type === 'month') return wrap(`<input id="${id}" type="${x.type}" data-bf="${esc(x.name)}" value="${esc(v)}">`)
    const dl = x.suggest ? U.memo(data, 'bsug:' + x.name, () => F.uniq(rows.map(x.suggest))) : null
    return wrap(
      `<input id="${id}" type="search" data-bf="${esc(x.name)}" value="${esc(v)}"${x.placeholder ? ` placeholder="${esc(x.placeholder)}"` : ''}${dl ? ` list="${id}-dl"` : ''}>` +
        (dl ? `<datalist id="${id}-dl">${dl.map((p) => `<option value="${esc(p)}"></option>`).join('')}</datalist>` : ''),
    )
  }

  /** Conteo, "Copiar a Excel", tabla y páginas (se redibuja al cambiar filtros sin tocar los campos). */
  function renderResults(mod, data) {
    const B = mod.base
    const st = state(mod)
    const rows = sortedRows(mod, data)
    const pages = Math.max(1, Math.ceil(rows.length / PAGE))
    const page = Math.min(st.page, pages - 1)
    const view = rows.slice(page * PAGE, page * PAGE + PAGE)
    const head = B.columns
      .map((c) => {
        const on = st.sort.key === c.key
        return `<th class="${c.num ? 'n' : ''}" aria-sort="${on ? (st.sort.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" class="th-sort" data-sort="${esc(c.key)}">${esc(c.label)}${
          on ? (st.sort.dir > 0 ? ' ▲' : ' ▼') : ''
        }</button></th>`
      })
      .join('')
    const body = view.length
      ? view.map((r) => `<tr>${B.columns.map((c) => `<td class="${(c.num ? 'n' : '') + (c.wrap ? ' w' : '')}">${c.cell ? c.cell(r) : esc(cellValue(c, r) ?? '')}</td>`).join('')}</tr>`).join('')
      : U.emptyRow(B.columns.length)
    return U.card(
      { title: `<span aria-live="polite">${B.count(rows)}</span>`, sub: '<button class="btn sm" type="button" data-base="copy">Copiar a Excel</button>' },
      `<div class="tbox"><table class="base" style="min-width:${B.minWidth}px"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>` +
        (pages > 1
          ? `<nav class="pager" aria-label="Paginación"><button class="btn" type="button" data-page="${page - 1}"${page ? '' : ' disabled'}>Anterior</button><span>Página ${page + 1} de ${pages}</span><button class="btn" type="button" data-page="${page + 1}"${
              page >= pages - 1 ? ' disabled' : ''
            }>Siguiente</button></nav>`
          : ''),
    )
  }

  function render(mod, data) {
    const B = mod.base
    return `<div class="wrap">
      ${U.card(
        { title: 'Filtros', sub: '<button class="btn sm" type="button" data-base="clear">Limpiar filtros</button>' },
        `<form class="bar" onsubmit="return false">${B.filters.map((x) => filterHtml(mod, data, x)).join('')}</form>`,
      )}
      <div id="base-res">${renderResults(mod, data)}</div>
    </div>`
  }

  async function copy(mod, data) {
    const B = mod.base
    const rows = sortedRows(mod, data)
    const head = B.columns.map((c) => c.label).join('\t')
    const body = rows.map((r) => B.columns.map((c) => copyText(cellValue(c, r), c.key)).join('\t')).join('\n')
    try {
      await navigator.clipboard.writeText(head + '\n' + body)
      U.toast(rows.length.toLocaleString('es-CL') + ' filas copiadas. Pégalas en Excel.')
    } catch {
      U.toast('No se pudo copiar desde este navegador.')
    }
  }

  /** Maneja un evento dentro de la base. Devuelve qué redibujar: true (todo), 'results' (solo la tabla), 'top' (todo y subir) o false. */
  function handle(mod, data, e) {
    const st = state(mod)
    const t = e.target
    if (e.type === 'input' || e.type === 'change') {
      const name = t.dataset && t.dataset.bf
      if (!name) return false
      // los <select> se aplican con "change"; los textos y fechas con "input"
      if (t.tagName === 'SELECT' ? e.type !== 'change' : e.type !== 'input') return false
      st.f = { ...st.f, [name]: t.value }
      st.page = 0
      return 'results'
    }
    if (e.type !== 'click') return false
    const b = t.closest('[data-sort],[data-page],[data-base]')
    if (!b) return false
    if (b.dataset.sort) {
      const k = b.dataset.sort
      st.sort = { key: k, dir: st.sort.key === k ? -st.sort.dir : 1 }
      return true
    }
    if (b.dataset.page != null && b.dataset.page !== '') {
      st.page = +b.dataset.page
      return 'top'
    }
    if (b.dataset.base === 'clear') {
      st.f = {}
      st.page = 0
      return true
    }
    if (b.dataset.base === 'copy') copy(mod, data)
    return false
  }

  /** Abre la base del módulo con estos filtros (desde un clic en el informe). */
  function setFilters(mod, f) {
    const prev = U.getPersisted(baseKey(mod.id))
    const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v))
    U.setPersisted(baseKey(mod.id), { f: clean, sort: (prev && prev.sort) || { ...mod.base.defaultSort }, page: 0 })
  }

  MDA.BaseView = { render, renderResults, handle, setFilters, sortedRows, baseKey }
})((window.MDA = window.MDA || {}))
