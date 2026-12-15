/* Contabilidad › Cuentas Relacionadas: cuentas 110712, 210502 y 210503 de Manager. */
;(function (MDA) {
  const { X, F, U } = MDA
  const { esc } = U
  const { col, txt, num, toIso } = X

  /** Cuentas de empresas relacionadas (saldos en $). */
  const CR_ACCOUNTS = {
    110712: 'Cuentas por Cobrar en $ (Por cobrar EERR)',
    210502: 'Cuentas por Pagar en $ (Por pagar EERR $)',
    210503: 'Cuentas por Pagar en UF (Por pagar EERR UF, saldos en $)',
  }
  const CR_CODES = ['110712', '210502', '210503']
  const SHORT = { 110712: 'Por cobrar EERR $', 210502: 'Por pagar EERR $', 210503: 'Por pagar EERR UF' }
  const CR_REQUIRED = ['CuentaContable', 'RUT', 'ClienteProveedor', 'U. Negocio', 'Saldo']

  /** Cuenta: valor más frecuente de CuentaContable o, si no se reconoce, el número en el nombre del archivo. */
  function detectAccount(rows, fileName) {
    const cnt = new Map()
    for (const r of rows) {
      const code = CR_CODES.find((c) => r.cta.replace(/\D/g, '').startsWith(c))
      if (code) cnt.set(code, (cnt.get(code) || 0) + 1)
    }
    const top = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0]
    if (top) return top[0]
    const m = fileName.match(/110712|210502|210503/)
    return m ? m[0] : ''
  }

  /**
   * Documento de cuenta corriente. U. Negocio = a quien le deben; ClienteProveedor = quien debe.
   * Saldo según contabilidad: positivo por cobrar, negativo por pagar.
   */
  function parse(wb, fileName) {
    const t = X.findTable(wb, CR_REQUIRED, { preferSheet: /cuenta\s*corriente/i })
    const rows = t.rows
      .filter((r) => txt(col(r, 'RUT')))
      .map((r) => ({
        cta: txt(col(r, 'CuentaContable')),
        un: txt(col(r, 'U. Negocio')) || txt(col(r, 'Empresa')),
        rut: txt(col(r, 'RUT')),
        cp: txt(col(r, 'ClienteProveedor')),
        doc: txt(col(r, 'Documento')),
        num: txt(col(r, 'NumDocumento')),
        fe: toIso(col(r, 'FechaEmision')),
        fv: toIso(col(r, 'FechaVencimiento')),
        debe: num(col(r, 'Debe')),
        haber: num(col(r, 'Haber')),
        saldo: num(col(r, 'Saldo')),
        det: txt(col(r, 'Detalle_1')),
      }))
    if (!rows.length) throw new X.ParseError('El archivo no tiene documentos (filas con RUT).')
    const account = detectAccount(rows, fileName)
    return {
      rows,
      account,
      resumen: `${F.int(rows.length)} documentos · saldo ${F.money(rows.reduce((s, r) => s + r.saldo, 0))}` + (account ? ` · cuenta ${account} detectada` : ' · no se detectó la cuenta'),
    }
  }

  // ---------- cálculos ----------
  const zero = () => Object.assign({ t: 0 }, Object.fromEntries(CR_CODES.map((c) => [c, 0])))

  /** Tabla dinámica: grupos (U. de Negocio o ClienteProveedor) × cuentas, suma de saldo. */
  function pivot(rows, by, opts = {}) {
    const gk = by
    const ck = by === 'un' ? 'cp' : 'un'
    const total = zero()
    const G = new Map()
    for (const r of rows) {
      let g = G.get(r[gk])
      if (!g) G.set(r[gk], (g = { k: r[gk], v: zero(), ch: new Map() }))
      let c = g.ch.get(r[ck])
      if (!c) g.ch.set(r[ck], (c = { k: r[ck], rut: by === 'un' ? r.rut : '', v: zero() }))
      for (const o of [total, g.v, c.v]) {
        o[r.cta] = (o[r.cta] || 0) + r.saldo
        o.t += r.saldo
      }
    }
    const nz = (v) => Math.abs(v.t) >= 1 || CR_CODES.some((a) => Math.abs(v[a]) >= 1)
    const sort = (a) => a.sort((x, y) => (opts.order === 'neto' ? y.v.t - x.v.t : x.k.localeCompare(y.k, 'es')))
    const groups = sort([...G.values()].map((g) => ({ k: g.k, v: g.v, ch: sort([...g.ch.values()].filter((c) => !opts.hideZero || nz(c.v))) })).filter((g) => g.ch.length))
    return { groups, total }
  }
  const sumAccount = (rows, code) => rows.filter((r) => r.cta === code).reduce((s, r) => s + r.saldo, 0)

  // ---------- informe ----------
  const moneyCell = (v, bold) => {
    if (!v || Math.abs(v) < 0.5) return ''
    const s = `<span class="${v < 0 ? 'ng' : ''}">${F.money(v)}</span>`
    return bold ? `<b>${s}</b>` : s
  }
  const cells = (v, bold) =>
    CR_CODES.map((a) => `<td class="n">${moneyCell(v[a], bold)}</td>`).join('') +
    `<td class="n"><b>${Math.abs(v.t) >= 0.5 ? `<span class="${v.t < 0 ? 'ng' : ''}">${F.money(v.t)}</span>` : '$0'}</b></td>`

  function filtered(data, u) {
    const q = u.q.toLowerCase().trim()
    const qr = q.replace(/[.\s]/g, '')
    return data.rows.filter((r) => (!u.un || r.un === u.un) && (!q || r.cp.toLowerCase().includes(q) || r.rut.replace(/\./g, '').toLowerCase().includes(qr)))
  }

  function render(data, u) {
    const uns = U.memo(data, 'uns', () => F.uniq(data.rows.map((r) => r.un)))
    const { groups, total } = pivot(filtered(data, u), u.by, { hideZero: u.hide0, order: u.order })
    const closed = new Set(u.closed)
    const nRel = groups.reduce((s, g) => s + g.ch.length, 0)
    const byUN = u.by === 'un'
    const neg = (v) => (v < 0 ? 'neg' : undefined)

    const body = groups.length
      ? groups
          .map((g) => {
            const open = !closed.has(g.k)
            return (
              `<tr class="grp"><td><button class="tg" type="button" data-act="toggle" data-arg="${esc(g.k)}" aria-expanded="${open}" aria-label="${esc((open ? 'Contraer ' : 'Expandir ') + g.k)}">${
                open ? '−' : '+'
              }</button>${esc(g.k)} <small>${g.ch.length}</small></td>${cells(g.v, true)}</tr>` +
              (open
                ? g.ch
                    .map((c) => U.goRow(byUN ? { un: g.k, cp: c.k } : { un: c.k, cp: g.k }, `<td>${esc(c.k)}${c.rut ? `<small>${esc(c.rut)}</small>` : ''}</td>${cells(c.v)}`, { cls: 'ch', title: 'Ver documentos' }))
                    .join('')
                : '')
            )
          })
          .join('')
      : U.emptyRow(5, 'Sin saldos para estos filtros')

    return `<div class="wrap">
      ${U.bar([
        U.field('U. de Negocio', U.select('un', u.un, U.opts(uns), { all: 'Todas' }), '1 1 260px'),
        U.field('Buscar ClienteProveedor o RUT', U.input('q', u.q, { placeholder: 'Ej: Cumbres o 76754384' }), '1 1 240px'),
        U.field('Agrupar por', U.seg('by', u.by, [['un', 'U. de Negocio'], ['cp', 'ClienteProveedor']], 'Agrupar por')),
        U.field('Ordenar', U.seg('order', u.order, [['az', 'A–Z'], ['neto', 'Saldo neto']], 'Ordenar')),
      ])}
      ${U.kpis([
        U.kpi('Por cobrar 110712', F.money(total['110712']), 'Cuentas por cobrar en $'),
        U.kpi('Por pagar 210502', F.money(total['210502']), 'Cuentas por pagar en $', neg(total['210502'])),
        U.kpi('Por pagar 210503', F.money(total['210503']), 'Cuentas por pagar en UF (saldo en $)', neg(total['210503'])),
        U.kpi('Posición neta', F.money(total.t), `${F.int(groups.length)} grupos · ${F.int(nRel)} relaciones`, neg(total.t)),
      ])}
      ${U.card(
        { title: 'Deuda EERR CLP · suma de saldo', sub: 'U. de Negocio: a quien le deben · ClienteProveedor: quien debe · negativo = por pagar (naranjo)' },
        `<div class="bar" style="margin-bottom:12px;align-items:center">
          <button class="btn" type="button" data-act="expand">Expandir todo</button>
          <button class="btn" type="button" data-act="collapse">Contraer todo</button>
          <label class="field check"><input type="checkbox" data-k="hide0" id="k-hide0"${u.hide0 ? ' checked' : ''}> Ocultar saldos en cero</label>
        </div>
        <div class="scroll"><table class="pv" style="min-width:820px"><thead>
          <tr><th rowspan="2">${byUN ? 'U. de Negocio / ClienteProveedor' : 'ClienteProveedor / U. de Negocio'}</th><th class="n h1">Por cobrar EERR</th><th class="h1" colspan="2" style="text-align:center">Por pagar EERR</th><th rowspan="2" class="n">Total general</th></tr>
          <tr><th class="n">110712</th><th class="n">210502</th><th class="n">210503</th></tr>
        </thead><tbody>${body}</tbody><tfoot><tr><td>Total general</td>${cells(total)}</tr></tfoot></table></div>`,
      )}
    </div>`
  }

  MDA.registerModule({
    id: 'cuentas-relacionadas',
    label: 'Cuentas Relacionadas',
    section: 'CONTABILIDAD',
    hint: 'Sube los Excel de cuenta corriente de Manager: 110712 (por cobrar $), 210502 (por pagar $) y 210503 (por pagar UF). Puedes subir 1, 2 o los 3 a la vez: cada archivo reemplaza solo su cuenta.',
    upload: 'accounts',
    accounts: CR_ACCOUNTS,
    accountOf: (r) => r.cta,
    withAccount: (r, cta) => ({ ...r, cta }),
    parse,
    calc: { CR_CODES, detectAccount, pivot, sumAccount },
    extraMeta(rows, _parsed, ctx) {
      const prev = (ctx.prev && ctx.prev.extra && ctx.prev.extra.cuentas) || {}
      const cuentas = { ...prev }
      ;(ctx.accounts || []).forEach((a, i) => {
        cuentas[a] = { corte: ctx.corte, archivo: ctx.files[i], n: rows.filter((r) => r.cta === a).length, cargado: ctx.cargado }
      })
      return { cuentas }
    },
    stamp(meta) {
      const c = (meta.extra && meta.extra.cuentas) || {}
      return {
        ok: CR_CODES.every((a) => c[a]),
        html:
          'Última actualización · ' +
          CR_CODES.map((a) => `${a}: ${c[a] ? `<b>corte ${F.fecha(c[a].corte)}</b>` : '<b class="warn">sin cargar</b>'}`).join(' · ') +
          ` · ${F.int(meta.n)} registros`,
      }
    },
    report: {
      init: () => ({ un: '', q: '', by: 'un', order: 'az', hide0: true, closed: [] }),
      render,
      onChange(u, key) {
        if (key === 'by') u.closed = []
      },
      actions: {
        toggle: (u, k) => (u.closed = u.closed.includes(k) ? u.closed.filter((x) => x !== k) : [...u.closed, k]),
        expand: (u) => (u.closed = []),
        collapse: (u, _a, data) => (u.closed = pivot(filtered(data, u), u.by, { hideZero: u.hide0, order: u.order }).groups.map((g) => g.k)),
      },
    },
    base: {
      filters: [
        { type: 'select', name: 'cta', label: 'Cuenta', flex: '1 1 220px', options: (rows) => F.uniq(rows.map((r) => r.cta)).map((a) => [a, a + ' · ' + (SHORT[a] || '')]) },
        { type: 'select', name: 'un', label: 'U. de Negocio', flex: '1 1 240px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.un))) },
        { type: 'text', name: 'rut', label: 'RUT', flex: '0 1 150px', placeholder: '76754384-0' },
        { type: 'text', name: 'cp', label: 'ClienteProveedor', flex: '1 1 220px', placeholder: 'Nombre', suggest: (r) => r.cp },
        { type: 'select', name: 'doc', label: 'Tipo documento', flex: '0 1 150px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.doc))) },
        { type: 'text', name: 'num', label: 'N° documento', flex: '0 1 140px' },
        { type: 'choice', name: 'dk', label: 'Fecha según', flex: '0 1 150px', choices: [['fe', 'Emisión'], ['fv', 'Vencimiento']] },
        { type: 'date', name: 'd1', label: 'Desde', flex: '0 1 160px' },
        { type: 'date', name: 'd2', label: 'Hasta', flex: '0 1 160px' },
      ],
      match: (r, f) =>
        (!f.cta || r.cta === f.cta) &&
        (!f.un || r.un === f.un) &&
        F.rutContains(r.rut, f.rut) &&
        (!f.cp || r.cp === f.cp || F.contains(r.cp, f.cp)) &&
        (!f.doc || r.doc === f.doc) &&
        F.contains(r.num, f.num) &&
        F.inRange(f.dk === 'fv' ? r.fv : r.fe, f.d1, f.d2),
      count: (rows) => F.int(rows.length) + ' documentos · saldo neto ' + F.money(rows.reduce((s, r) => s + r.saldo, 0)),
      minWidth: 1450,
      defaultSort: { key: 'fe', dir: -1 },
      columns: [
        { key: 'cta', label: 'Cuenta', cell: (r) => `<span class="pill">${esc(r.cta)}</span>` },
        { key: 'un', label: 'U. de Negocio', wrap: true },
        { key: 'rut', label: 'RUT' },
        { key: 'cp', label: 'ClienteProveedor', wrap: true },
        { key: 'doc', label: 'Tipo doc.', cell: (r) => `<span class="pill">${esc(r.doc)}</span>` },
        { key: 'num', label: 'N° doc.', num: true },
        { key: 'fe', label: 'F. emisión', cell: (r) => F.fecha(r.fe) },
        { key: 'fv', label: 'F. vencimiento', cell: (r) => F.fecha(r.fv) },
        { key: 'debe', label: 'Debe', num: true, cell: (r) => F.money(r.debe) },
        { key: 'haber', label: 'Haber', num: true, cell: (r) => F.money(r.haber) },
        { key: 'saldo', label: 'Saldo', num: true, cell: (r) => `<b class="${r.saldo < 0 ? 'ng' : ''}">${F.money(r.saldo)}</b>` },
        { key: 'det', label: 'Detalle', wrap: true },
      ],
    },
  })
})((window.MDA = window.MDA || {}))
