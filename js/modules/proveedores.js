/* Tesorería › Proveedores: cuenta corriente de proveedores (Manager). Saldo negativo = deuda. */
;(function (MDA) {
  const { X, F, U } = MDA
  const { esc } = U
  const { col, txt, num, toIso } = X

  const PROV_REQUIRED = ['RUT', 'ClienteProveedor', 'Documento', 'NumDocumento', 'FechaEmision', 'FechaVencimiento', 'Debe', 'Haber', 'Saldo', 'Empresa']

  function parse(wb) {
    const t = X.findTable(wb, PROV_REQUIRED, { preferSheet: /cuenta\s*corriente/i })
    const rows = t.rows
      .filter((r) => txt(col(r, 'RUT')))
      .map((r) => ({
        cta: txt(col(r, 'CuentaContable')),
        emp: txt(col(r, 'Empresa')) || txt(col(r, 'U. Negocio')),
        un: txt(col(r, 'U. Negocio')),
        rut: txt(col(r, 'RUT')),
        prov: txt(col(r, 'ClienteProveedor')),
        doc: txt(col(r, 'Documento')),
        num: txt(col(r, 'NumDocumento')),
        fe: toIso(col(r, 'FechaEmision')),
        fv: toIso(col(r, 'FechaVencimiento')),
        debe: num(col(r, 'Debe')),
        haber: num(col(r, 'Haber')),
        saldo: num(col(r, 'Saldo')),
        cc: txt(col(r, 'C.C.')),
        det: txt(col(r, 'Detalle_1')),
        ref: txt(col(r, 'Referencia')),
      }))
    if (!rows.length) throw new X.ParseError('El archivo no tiene documentos (filas con RUT).')
    const deuda = -rows.reduce((s, r) => s + r.saldo, 0)
    return { rows, resumen: `${F.int(rows.length)} documentos · deuda total ${F.money(deuda)}` }
  }

  // ---------- cálculos ----------
  const TRAMOS = [
    { k: 'pv', label: 'Por vencer', color: 'var(--t0)' },
    { k: 'b30', label: 'Hasta 30 días', color: 'var(--t1)' },
    { k: 'b60', label: 'Más de 30', color: 'var(--t2)' },
    { k: 'b90', label: 'Más de 60', color: 'var(--t3)' },
    { k: 'b90p', label: 'Más de 90', color: 'var(--t4)' },
  ]

  /** Días = fecha de corte − fecha de vencimiento (o emisión). null si no hay fecha. */
  function dias(r, corte, base = 'venc') {
    const f = base === 'venc' ? r.fv : r.fe
    return f ? F.dayNumber(corte) - F.dayNumber(f) : null
  }
  /** Tramo: Por vencer si días ≤ 0 (o sin fecha). */
  function tramo(d) {
    if (d === null || d <= 0) return 'pv'
    return d <= 30 ? 'b30' : d <= 60 ? 'b60' : d <= 90 ? 'b90' : 'b90p'
  }
  /** Agrupa la deuda (−saldo) por tramo. */
  function agrupar(rows, corte, base, key, name) {
    const m = new Map()
    for (const r of rows) {
      const k = key(r)
      let a = m.get(k)
      if (!a) m.set(k, (a = { k, name: name(r), rut: r.rut, n: 0, pv: 0, b30: 0, b60: 0, b90: 0, b90p: 0, t: 0 }))
      const v = -r.saldo
      a[tramo(dias(r, corte, base))] += v
      a.t += v
      a.n++
    }
    return [...m.values()].sort((x, y) => y.t - x.t)
  }
  const totales = (rows, corte, base) => agrupar(rows, corte, base, () => 'total', () => 'Total')[0] || { k: 'total', name: 'Total', rut: '', n: 0, pv: 0, b30: 0, b60: 0, b90: 0, b90p: 0, t: 0 }
  /** Deuda vencida: siempre según fecha de vencimiento (días > 0). */
  const deudaVencida = (rows, corte) =>
    rows.reduce((s, r) => {
      const d = dias(r, corte, 'venc')
      return d !== null && d > 0 ? s - r.saldo : s
    }, 0)

  // ---------- informe ----------
  const cells = (a) => TRAMOS.map((t) => `<td class="n">${a[t.k] ? F.money(a[t.k]) : '–'}</td>`).join('') + `<td class="n"><b>${F.money(a.t)}</b></td>`
  const heads = TRAMOS.map((t) => `<th class="n">${t.label}</th>`).join('') + '<th class="n">Total</th>'

  function render(data, u) {
    const corte = data.meta.corte
    const all = data.rows
    const emps = U.memo(data, 'emps', () => F.uniq(all.map((r) => r.emp)))
    const rows = all.filter((r) => !u.emp || r.emp === u.emp)
    const tot = totales(rows, corte, u.base)
    const vencida = deudaVencida(rows, corte)
    const byEmp = agrupar(rows, corte, u.base, (r) => r.emp, (r) => r.emp)
    const q = u.q.toLowerCase().replace(/\./g, '').trim()
    const byProv = agrupar(rows, corte, u.base, (r) => r.rut, (r) => r.prov).filter((a) => !q || a.name.toLowerCase().includes(q) || a.rut.replace(/\./g, '').toLowerCase().includes(q))
    const nProv = new Set(rows.map((r) => r.rut)).size

    return `<div class="wrap">
      ${U.bar([
        U.field('Empresa', U.select('emp', u.emp, U.opts(emps), { all: 'Todas las empresas' }), '1 1 280px'),
        U.field('Antigüedad calculada desde', U.seg('base', u.base, [['venc', 'Vencimiento'], ['emi', 'Emisión']], 'Antigüedad calculada desde')),
      ])}
      ${U.kpis([
        U.kpi('Deuda total con proveedores', F.money(tot.t), F.int(tot.n) + ' documentos'),
        U.kpi('Deuda vencida', F.money(vencida), F.pct(vencida, tot.t) + ' del total'),
        U.kpi('Más de 90 días', F.money(tot.b90p), F.pct(tot.b90p, tot.t) + ' del total', 'warn'),
        U.kpi('Proveedores con saldo', F.int(nProv), 'en ' + F.int(byEmp.length) + ' empresas'),
      ])}
      ${U.card(
        { title: 'Saldo por tramo de ' + (u.base === 'venc' ? 'vencimiento' : 'antigüedad desde emisión'), sub: 'Días al corte ' + F.fecha(corte) },
        U.stackBar(
          TRAMOS.map((t) => ({ v: tot[t.k], color: t.color, title: t.label + ': ' + F.money(tot[t.k]) })),
          { big: true, label: 'Distribución de la deuda por tramo' },
        ) + U.legend(TRAMOS.map((t) => ({ color: t.color, label: t.label, value: F.money(tot[t.k]), sub: F.pct(tot[t.k], tot.t) }))),
      )}
      ${U.card(
        { title: 'Saldo de la deuda por empresa', sub: byEmp.length + ' empresas · clic para ver documentos' },
        `<div class="scroll"><table><thead><tr><th>Empresa</th><th class="n">Docs</th>${heads}</tr></thead><tbody>${byEmp
          .map((a) => U.goRow({ emp: a.k }, `<td>${esc(a.name)}</td><td class="n">${a.n}</td>${cells(a)}`))
          .join('')}</tbody><tfoot><tr><td>Total</td><td class="n">${tot.n}</td>${cells(tot)}</tr></tfoot></table></div>`,
      )}
      ${U.card(
        { title: 'Saldo de la deuda por proveedor', sub: 'Clic en un proveedor para ver sus documentos' },
        U.bar(U.field('Buscar proveedor o RUT', U.input('q', u.q, { placeholder: 'Ej: Arquitectos o 76016153' }), '1 1 280px')) +
          `<div class="tbox" style="margin-top:12px"><table><thead><tr><th>RUT</th><th>Proveedor</th><th class="n">Docs</th>${heads}</tr></thead><tbody>${
            byProv.length
              ? byProv.map((a) => U.goRow({ rut: a.rut, emp: u.emp }, `<td class="nowrap">${esc(a.rut)}</td><td>${esc(a.name)}</td><td class="n">${a.n}</td>${cells(a)}`)).join('')
              : U.emptyRow(9, 'Ningún proveedor coincide con la búsqueda')
          }</tbody></table></div>`,
      )}
    </div>`
  }

  MDA.registerModule({
    id: 'proveedores',
    label: 'Proveedores',
    section: 'TESORERÍA',
    hint: 'Exporta desde Manager la cuenta corriente de proveedores (Informe_Proveedores_dd.mm.xlsx, hoja “Cuenta corriente”).',
    upload: 'single',
    parse,
    calc: { TRAMOS, dias, tramo, agrupar, totales, deudaVencida },
    report: { init: () => ({ emp: '', base: 'venc', q: '' }), render },
    base: {
      prep: (rows, meta) => rows.map((r) => ({ ...r, dias: r.fv ? F.dayNumber(meta.corte) - F.dayNumber(r.fv) : null })),
      filters: [
        { type: 'select', name: 'emp', label: 'Empresa', flex: '1 1 240px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.emp))) },
        { type: 'text', name: 'rut', label: 'RUT proveedor', flex: '1 1 150px', placeholder: '76016153-5' },
        { type: 'text', name: 'prov', label: 'Proveedor', flex: '1 1 220px', placeholder: 'Nombre', suggest: (r) => r.prov },
        { type: 'select', name: 'doc', label: 'Tipo de documento', flex: '0 1 160px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.doc))) },
        { type: 'text', name: 'num', label: 'N° documento', flex: '0 1 140px' },
        { type: 'choice', name: 'dk', label: 'Fecha según', flex: '0 1 150px', choices: [['fe', 'Emisión'], ['fv', 'Vencimiento']] },
        { type: 'date', name: 'd1', label: 'Desde', flex: '0 1 160px' },
        { type: 'date', name: 'd2', label: 'Hasta', flex: '0 1 160px' },
      ],
      match: (r, f) =>
        (!f.emp || r.emp === f.emp) && F.rutContains(r.rut, f.rut) && F.contains(r.prov, f.prov) && (!f.doc || r.doc === f.doc) && F.contains(r.num, f.num) && F.inRange(f.dk === 'fv' ? r.fv : r.fe, f.d1, f.d2),
      count: (rows) => F.int(rows.length) + ' documentos · deuda ' + F.money(-rows.reduce((s, r) => s + r.saldo, 0)),
      minWidth: 1500,
      defaultSort: { key: 'fv', dir: 1 },
      columns: [
        { key: 'emp', label: 'Empresa', wrap: true },
        { key: 'rut', label: 'RUT' },
        { key: 'prov', label: 'Proveedor', wrap: true },
        { key: 'doc', label: 'Tipo doc.', cell: (r) => `<span class="pill">${esc(r.doc)}</span>` },
        { key: 'num', label: 'N° doc.', num: true },
        { key: 'fe', label: 'F. emisión', cell: (r) => F.fecha(r.fe) },
        { key: 'fv', label: 'F. vencimiento', cell: (r) => F.fecha(r.fv) },
        { key: 'dias', label: 'Días venc.', num: true, cell: (r) => (r.dias == null ? '' : r.dias > 0 ? `<span class="${r.dias > 90 ? 'warn b' : ''}">${r.dias}</span>` : 'Por vencer') },
        { key: 'debe', label: 'Debe', num: true, cell: (r) => F.money(r.debe) },
        { key: 'haber', label: 'Haber', num: true, cell: (r) => F.money(r.haber) },
        { key: 'saldo', label: 'Saldo', num: true, cell: (r) => `<b class="${r.saldo > 0 ? 'pos' : ''}">${F.money(r.saldo)}</b>` },
        { key: 'cc', label: 'Centro costo' },
        { key: 'det', label: 'Detalle', wrap: true },
      ],
    },
  })
})((window.MDA = window.MDA || {}))
