/*
 * Piezas de interfaz: funciones que devuelven HTML (texto). Los informes se dibujan con ellas y
 * la app (js/app.js) conecta los eventos por delegación:
 *   data-k="campo"                 en <input>/<select>: guarda el valor en el estado del informe
 *   data-k="campo" data-v="valor"  en <button>: guarda ese valor
 *   data-go='{"emp":"X"}'          en <tr>: abre la Base de datos con esos filtros
 *   data-act="accion" data-arg="x" en cualquier elemento: llama report.actions[accion](st, arg)
 */
;(function (MDA) {
  const esc = (v) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  const json = (o) => esc(JSON.stringify(o))
  const join = (a) => (Array.isArray(a) ? a.join('') : a ?? '')
  const st = (s) => (s ? ` style="${esc(s)}"` : '')

  const U = {
    esc,
    json,
    join,
    card({ title, sub, cls = '', style, id } = {}, body = '') {
      return `<section class="card ${cls}"${st(style)}${id ? ` id="${esc(id)}"` : ''}>${title ? `<h2><span>${title}</span>${sub ? `<small>${sub}</small>` : ''}</h2>` : ''}${join(body)}</section>`
    },
    kpi(label, value, sub, tone) {
      const c = tone === 'warn' ? 'warn' : tone === 'neg' ? 'ng' : tone === 'small' ? 'kpi-small' : ''
      return `<div class="kpi"><span>${label}</span><b class="${c}">${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`
    },
    kpis: (items, compact) => `<div class="kpis${compact ? ' k6' : ''}">${join(items)}</div>`,
    /** Botones segmentados: options = [[valor, texto], …] */
    seg(name, value, options, label) {
      return `<span class="seg" role="group" aria-label="${esc(label)}">${options
        .map(([k, l]) => `<button type="button" data-k="${esc(name)}" data-v="${esc(k)}" class="${value === k ? 'on' : ''}" aria-pressed="${value === k}">${esc(l)}</button>`)
        .join('')}</span>`
    },
    field: (label, control, flex) => `<label class="field"${st(flex ? 'flex:' + flex : '')}>${label}${control}</label>`,
    /** <select> ligado al estado. all = texto de la opción vacía (null = sin opción vacía). */
    select(name, value, options, { all = 'Todos', id, label, attrs = '' } = {}) {
      return `<select data-k="${esc(name)}" id="${esc(id || 'k-' + name)}"${label ? ` aria-label="${esc(label)}"` : ''} ${attrs}>${
        all !== null ? `<option value="">${esc(all)}</option>` : ''
      }${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
    },
    input(name, value, { type = 'search', placeholder = '', id, label, attrs = '' } = {}) {
      return `<input type="${type}" data-k="${esc(name)}" id="${esc(id || 'k-' + name)}" value="${esc(value)}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''} ${attrs}>`
    },
    bar: (body) => `<div class="bar">${join(body)}</div>`,
    legend(items) {
      return `<div class="legend">${items
        .map((it) => {
          const sw = it.color
            ? `<i style="${esc(it.dashed ? 'background:none;border:2px dashed ' + it.color : it.outline ? 'background:none;border:2px solid ' + it.color : 'background:' + it.color)}"></i>`
            : ''
          return `<div><span>${sw}${it.label}</span>${it.value != null ? `<b>${it.value}</b>` : ''}${it.sub != null ? `<span>${it.sub}</span>` : ''}</div>`
        })
        .join('')}</div>`
    },
    /** Barra apilada horizontal: segments = [{v, color, title, text, dark}] */
    stackBar(segments, { big, label, darkText } = {}) {
      const total = segments.reduce((s, x) => s + Math.max(0, x.v), 0) || 1
      return `<div class="stack${big ? ' big' : ''}" role="img" aria-label="${esc(label)}">${segments
        .filter((s) => s.v > 0)
        .map(
          (s) =>
            `<div class="sg" style="width:${(s.v / total) * 100}%;background:${esc(s.color)}"${s.title ? ` title="${esc(s.title)}"` : ''}>${
              s.text && s.v / total > 0.07 ? `<span style="color:${s.dark || darkText ? '#13203A' : '#fff'}">${s.text}</span>` : ''
            }</div>`,
        )
        .join('')}</div>`
    },
    hbar: (value, max, text) => `<div class="hb"><div style="width:${(Math.max(0, value) / (max || 1)) * 100}%"></div>${text ? `<span>${text}</span>` : ''}</div>`,
    emptyRow: (cols, text = 'Sin registros para estos filtros') => `<tr><td colspan="${cols}" class="empty-row">${text}</td></tr>`,
    /** Fila clicable (y con teclado) que abre la base filtrada. */
    goRow: (filters, cells, { cls = '', title } = {}) => `<tr class="click ${cls}" tabindex="0" data-go="${json(filters)}"${title ? ` title="${esc(title)}"` : ''}>${join(cells)}</tr>`,
    /** Fila clicable que ejecuta una acción del informe. */
    actRow: (act, arg, cells, { cls = '', title, attrs = '' } = {}) =>
      `<tr class="click ${cls}" tabindex="0" data-act="${esc(act)}" data-arg="${esc(arg)}"${title ? ` title="${esc(title)}"` : ''} ${attrs}>${join(cells)}</tr>`,
    opts: (vals) => vals.map((v) => [v, v]),
  }

  // ---------- avisos ----------
  let timer
  U.toast = function (text) {
    const el = document.getElementById('toast')
    if (!el) return
    el.textContent = text
    el.hidden = false
    clearTimeout(timer)
    timer = setTimeout(() => (el.hidden = true), 5000)
  }

  // ---------- estado de UI en memoria (sobrevive al cambiar de pestaña o de informe) ----------
  const mem = new Map()
  U.getPersisted = (k) => mem.get(k)
  U.setPersisted = (k, v) => mem.set(k, v)
  U.persisted = (k, init) => {
    if (!mem.has(k)) mem.set(k, typeof init === 'function' ? init() : init)
    return mem.get(k)
  }

  // ---------- memo por dataset (cálculos que dependen solo de los datos) ----------
  const memo = new WeakMap()
  U.memo = (obj, key, fn) => {
    let m = memo.get(obj)
    if (!m) memo.set(obj, (m = new Map()))
    if (!m.has(key)) m.set(key, fn())
    return m.get(key)
  }

  U.icons = {
    upload: (size = 16) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>`,
    user: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>`,
    moon: `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z" fill="#F6C343" stroke="#D99A1E" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
    sun: `<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><g stroke="#F59E0B" stroke-width="2.2" stroke-linecap="round"><path d="M12 1.8v2.6M12 19.6v2.6M4.8 4.8l1.8 1.8M17.4 17.4l1.8 1.8M1.8 12h2.6M19.6 12h2.6M4.8 19.2l1.8-1.8M17.4 6.6l1.8-1.8"/></g><circle cx="12" cy="12" r="5" fill="#FBBF24" stroke="#F59E0B" stroke-width="1.2"/></svg>`,
  }

  MDA.U = U
  /** Módulos registrados (cada archivo de js/modules llama a MDA.registerModule). */
  MDA.MODULES = []
  MDA.MODS = {}
  MDA.registerModule = (m) => {
    MDA.MODULES.push(m)
    MDA.MODS[m.id] = m
  }
})((window.MDA = window.MDA || {}))
