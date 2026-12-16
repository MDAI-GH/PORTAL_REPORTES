/*
 * Contabilidad › Análisis Proveedores: toda obligación con terceros con documento tributario.
 * Cuatro cuentas de Manager, cada una en su propio Excel:
 *   210401 Proveedores           ↔ 110702 Anticipo proveedores
 *   210302 Honorarios por pagar  ↔ 110707 Anticipo honorarios
 * Saldo contable: negativo = deuda (cuentas por pagar), positivo = anticipo entregado.
 * Deuda neta = deuda − anticipos = −(suma de saldos).
 */
;(function (MDA) {
  const { X, F, U } = MDA
  const { esc } = U
  const { col, txt, num, toIso } = X

  const ACCOUNTS = {
    210401: 'Proveedores',
    110702: 'Anticipo proveedores',
    210302: 'Honorarios por pagar',
    110707: 'Anticipo honorarios',
  }
  const CODES = ['210401', '110702', '210302', '110707']
  const DEUDA = ['210401', '210302']
  const ANT = ['110702', '110707']
  /** Pares deuda ↔ anticipo de la misma naturaleza. */
  const PAIRS = [
    { k: 'prov', label: 'Proveedores', deuda: '210401', ant: '110702' },
    { k: 'hon', label: 'Honorarios', deuda: '210302', ant: '110707' },
  ]
  const isAnt = (cta) => ANT.includes(cta)
  /** Monto en sentido natural: deuda positiva en 210401/210302, anticipo positivo en 110702/110707. */
  const monto = (r) => (isAnt(r.cta) ? r.saldo : -r.saldo)

  const REQUIRED = ['RUT', 'ClienteProveedor', 'Documento', 'NumDocumento', 'FechaEmision', 'FechaVencimiento', 'Debe', 'Haber', 'Saldo', 'Empresa']

  /** Cuenta: valor más frecuente de CuentaContable o, si no se reconoce, el número en el nombre del archivo. */
  function detectAccount(rows, fileName) {
    const cnt = new Map()
    for (const r of rows) {
      const code = CODES.find((c) => r.cta.replace(/\D/g, '').startsWith(c))
      if (code) cnt.set(code, (cnt.get(code) || 0) + 1)
    }
    const top = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0]
    if (top) return top[0]
    const m = String(fileName || '').match(/210401|110702|210302|110707/)
    return m ? m[0] : ''
  }

  function parse(wb, fileName) {
    const t = X.findTable(wb, REQUIRED, { preferSheet: /cuenta\s*corriente/i })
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
    const account = detectAccount(rows, fileName)
    const saldo = rows.reduce((s, r) => s + r.saldo, 0)
    return {
      rows,
      account,
      resumen: `${F.int(rows.length)} documentos · saldo ${F.money(saldo)}` + (account ? ` · cuenta ${account} (${ACCOUNTS[account]}) detectada` : ' · no se detectó la cuenta'),
    }
  }

  // ---------- cálculos ----------
  const TRAMOS = [
    { k: 'pv', label: 'Por vencer', color: 'var(--t0)' },
    { k: 'b30', label: 'Hasta 30 días', color: 'var(--t1)' },
    { k: 'b60', label: 'Más de 30', color: 'var(--t2)' },
    { k: 'b90', label: 'Más de 60', color: 'var(--t3)' },
    { k: 'b90p', label: 'Más de 90', color: 'var(--t4)' },
  ]
  /** Antigüedad de los anticipos: días desde que se entregaron (fecha de emisión). */
  const TRAMOS_ANT = [
    { k: 'b30', label: 'Hasta 30 días', color: 'var(--t1)' },
    { k: 'b60', label: '31 a 60', color: 'var(--t2)' },
    { k: 'b90', label: '61 a 90', color: 'var(--t3)' },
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
  const tramoAnt = (d) => (d === null || d <= 30 ? 'b30' : d <= 60 ? 'b60' : d <= 90 ? 'b90' : 'b90p')

  const zeroT = () => ({ n: 0, pv: 0, b30: 0, b60: 0, b90: 0, b90p: 0, t: 0 })
  /** Antigüedad de una cuenta: deuda según `base`; anticipos siempre desde emisión. */
  function aging(rows, corte, base) {
    const out = Object.fromEntries(CODES.map((c) => [c, zeroT()]))
    for (const r of rows) {
      const a = out[r.cta]
      if (!a) continue
      const v = monto(r)
      const k = isAnt(r.cta) ? tramoAnt(dias(r, corte, 'emi')) : tramo(dias(r, corte, base))
      a[k] += v
      a.t += v
      a.n++
    }
    return out
  }
  /** Deuda vencida (cuentas por pagar): siempre según fecha de vencimiento (días > 0). */
  const deudaVencida = (rows, corte) =>
    rows.reduce((s, r) => {
      if (isAnt(r.cta)) return s
      const d = dias(r, corte, 'venc')
      return d !== null && d > 0 ? s + monto(r) : s
    }, 0)

  const zeroV = () => ({ 210401: 0, 110702: 0, 210302: 0, 110707: 0, n: 0 })
  const add = (v, r) => {
    if (v[r.cta] === undefined) return
    v[r.cta] += monto(r)
    v.n++
  }
  /** Montos por cuenta (sentido natural) + netos por par y total. */
  function netos(v) {
    v.prov = v['210401'] - v['110702']
    v.hon = v['210302'] - v['110707']
    v.neto = v.prov + v.hon
    v.deuda = v['210401'] + v['210302']
    v.ant = v['110702'] + v['110707']
    return v
  }
  function sumar(rows) {
    const v = zeroV()
    for (const r of rows) add(v, r)
    return netos(v)
  }
  function porEmpresa(rows) {
    const m = new Map()
    for (const r of rows) {
      let a = m.get(r.emp)
      if (!a) m.set(r.emp, (a = { k: r.emp, v: zeroV() }))
      add(a.v, r)
    }
    return [...m.values()].map((a) => ({ ...a, v: netos(a.v) })).sort((x, y) => x.k.localeCompare(y.k, 'es'))
  }

  const SIT = {
    reclas: { label: 'Revisar clasificación', cls: 'warn', hint: 'El anticipo está en una cuenta y el documento del tercero en la otra (proveedores ↔ honorarios)' },
    sindoc: { label: 'Anticipo sin documento', cls: 'pend', hint: 'Hay anticipo y no hay documento tributario por pagar: solicitar el documento' },
    cruzar: { label: 'Anticipo por aplicar', cls: 'oth', hint: 'Hay anticipo y documento por pagar: aplicar el anticipo contra el documento' },
    favor: { label: 'Saldo a favor', cls: 'pend', hint: 'La cuenta por pagar queda con saldo deudor (notas de crédito o pagos en exceso sin aplicar)' },
    ok: { label: 'Solo deuda', cls: 'ok', hint: 'Deuda documentada sin anticipos' },
  }
  const SIT_ORDER = ['reclas', 'sindoc', 'cruzar', 'favor', 'ok']
  const EPS = 0.5

  /**
   * Situaciones de un tercero en una empresa (puede tener varias) y montos de anticipo por revisar.
   * Se calcula siempre con las cuatro cuentas, aunque el informe muestre solo una naturaleza.
   */
  function situaciones(v) {
    const s = new Set()
    const monto = { sindoc: { prov: 0, hon: 0 }, reclas: { prov: 0, hon: 0 } }
    for (const p of PAIRS) {
      const other = PAIRS.find((x) => x !== p)
      const ant = v[p.ant] > EPS
      if (ant && v[p.deuda] > EPS) s.add('cruzar')
      else if (ant && v[other.deuda] > EPS) {
        s.add('reclas')
        monto.reclas[p.k] += v[p.ant]
      } else if (ant) {
        s.add('sindoc')
        monto.sindoc[p.k] += v[p.ant]
      }
      if (v[p.deuda] < -EPS) s.add('favor')
    }
    if (!s.size && v.deuda > EPS) s.add('ok')
    return { sit: SIT_ORDER.filter((k) => s.has(k)), monto }
  }

  /** Terceros por empresa + RUT: un anticipo solo rebaja la deuda de la misma empresa. */
  function terceros(rows) {
    const m = new Map()
    for (const r of rows) {
      const k = r.emp + '|' + r.rut
      let a = m.get(k)
      if (!a) m.set(k, (a = { k, emp: r.emp, rut: r.rut, name: r.prov, v: zeroV() }))
      add(a.v, r)
    }
    return [...m.values()]
      .map((a) => {
        netos(a.v)
        return { ...a, ...situaciones(a.v) }
      })
      .filter((a) => CODES.some((c) => Math.abs(a.v[c]) > EPS))
  }

  // ---------- informe ----------
  const amt = (v) => (Math.abs(v) < EPS ? '–' : `<span class="${v < 0 ? 'ng' : ''}">${F.money(v)}</span>`)
  const pairsOf = (ver) => PAIRS.filter((p) => !ver || p.k === ver)
  const codesOf = (ver) => pairsOf(ver).flatMap((p) => [p.deuda, p.ant])
  const pill = (k) => `<span class="st ${SIT[k].cls}" title="${esc(SIT[k].hint)}">${esc(SIT[k].label)}</span>`
  const lnk = (f, html, title) => `<button type="button" class="lnk" data-go="${U.json(f)}" title="${esc(title)}">${html}</button>`

  const filtrar = (data, u) => data.rows.filter((r) => !u.emp || r.emp === u.emp)

  function render(data, u) {
    const corte = data.meta.corte
    const loaded = (data.meta.extra && data.meta.extra.cuentas) || {}
    const emps = U.memo(data, 'emps', () => F.uniq(data.rows.map((r) => r.emp)))
    const pairs = pairsOf(u.ver)
    const codes = codesOf(u.ver)
    const empRows = filtrar(data, u)
    const rows = empRows.filter((r) => codes.includes(r.cta))
    const tot = sumar(rows)
    const vencida = deudaVencida(rows, corte)
    // situaciones con las cuatro cuentas; la vista (Todo / Proveedores / Honorarios) solo filtra qué terceros y columnas se muestran
    const all = terceros(empRows).filter((a) => codes.some((c) => Math.abs(a.v[c]) > EPS))
    const enVista = (a, k) => pairs.reduce((s, p) => s + a.monto[k][p.k], 0)
    const cuenta = (sit) => all.filter((a) => a.sit.includes(sit) && (sit !== 'sindoc' && sit !== 'reclas' ? true : enVista(a, sit) > EPS))
    const sinDoc = cuenta('sindoc')
    const sets = {}
    const cuentaSet = (k) => sets[k] || (sets[k] = new Set(cuenta(k)))
    const montoSinDoc = sinDoc.reduce((s, a) => s + enVista(a, 'sindoc'), 0)
    const montoReclas = cuenta('reclas').reduce((s, a) => s + enVista(a, 'reclas'), 0)
    const missing = CODES.filter((c) => codes.includes(c) && !loaded[c] && !data.rows.some((r) => r.cta === c))

    // ----- neteo por cuenta -----
    const empF = u.emp ? { emp: u.emp } : {}
    const neteoRow = (p) => {
      const d = tot[p.deuda]
      const a = tot[p.ant]
      return `<tr><td><b>${p.label}</b></td>
        <td>${lnk({ ...empF, cta: p.deuda }, `<span class="pill">${p.deuda}</span> ${ACCOUNTS[p.deuda]}`, 'Ver documentos de ' + ACCOUNTS[p.deuda])}</td><td class="n">${amt(d)}</td>
        <td>${lnk({ ...empF, cta: p.ant }, `<span class="pill">${p.ant}</span> ${ACCOUNTS[p.ant]}`, 'Ver documentos de ' + ACCOUNTS[p.ant])}</td><td class="n">${amt(a)}</td>
        <td class="n"><b>${amt(d - a)}</b></td><td class="n">${d > EPS ? F.pct(Math.min(a, d), d) : a > EPS ? 'sin deuda' : '–'}</td></tr>`
    }
    const neteo = U.card(
      { title: 'Neteo de la deuda con anticipos', sub: 'Deuda documentada − anticipos entregados = deuda neta · clic en una cuenta para ver sus documentos' },
      `<div class="scroll"><table style="min-width:760px"><thead><tr><th>Naturaleza</th><th>Cuenta por pagar</th><th class="n">Saldo por pagar</th><th>Cuenta de anticipo</th><th class="n">Anticipos</th><th class="n">Deuda neta</th><th class="n">Cubierto con anticipos</th></tr></thead>
      <tbody>${pairs.map(neteoRow).join('')}</tbody>
      ${pairs.length > 1 ? `<tfoot><tr><td colspan="2">Total</td><td class="n">${amt(tot.deuda)}</td><td></td><td class="n">${amt(tot.ant)}</td><td class="n"><b>${amt(tot.neto)}</b></td><td class="n">${tot.deuda > EPS ? F.pct(Math.min(tot.ant, tot.deuda), tot.deuda) : '–'}</td></tr></tfoot>` : ''}
      </table></div>
      <p class="note">Proveedores y honorarios tienen la misma naturaleza (obligaciones con terceros); se separan porque el documento tributario es distinto: factura en 210401, boleta de honorarios en 210302. Una deuda neta negativa (naranjo) indica anticipos mayores que la deuda documentada.</p>`,
    )

    // ----- por empresa -----
    const byEmp = porEmpresa(rows)
    const empCells = (v) => pairs.map((p) => `<td class="n">${amt(v[p.deuda])}</td><td class="n">${amt(v[p.ant])}</td><td class="n"><b>${amt(v[p.k])}</b></td>`).join('') + (pairs.length > 1 ? `<td class="n"><b>${amt(v.neto)}</b></td>` : '')
    const empHead1 = pairs.map((p) => `<th class="h1" colspan="3" style="text-align:center">${p.label}</th>`).join('') + (pairs.length > 1 ? '<th rowspan="2" class="n">Deuda neta total</th>' : '')
    const empHead2 = pairs.map((p) => `<th class="n">Por pagar ${p.deuda}</th><th class="n">Anticipo ${p.ant}</th><th class="n">Neto</th>`).join('')
    const porEmp = U.card(
      { title: 'Neteo por empresa', sub: byEmp.length + ' empresas · clic para ver documentos' },
      `<div class="scroll"><table class="pv" style="min-width:${pairs.length > 1 ? 1050 : 620}px"><thead><tr><th rowspan="2">Empresa</th>${empHead1}</tr><tr>${empHead2}</tr></thead><tbody>${
        byEmp.length ? byEmp.map((a) => U.goRow({ emp: a.k }, `<td>${esc(a.k)}</td>${empCells(a.v)}`)).join('') : U.emptyRow(9)
      }</tbody><tfoot><tr><td>Total</td>${empCells(tot)}</tr></tfoot></table></div>`,
    )

    // ----- análisis por tercero -----
    const q = u.q.toLowerCase().trim()
    const qr = q.replace(/[.\s]/g, '')
    const list = all
      .filter((a) => (!u.sit || cuentaSet(u.sit).has(a)) && (!q || a.name.toLowerCase().includes(q) || a.rut.replace(/\./g, '').toLowerCase().includes(qr)))
      .sort((x, y) => (u.order === 'az' ? x.name.localeCompare(y.name, 'es') : u.order === 'ant' ? y.v.ant - x.v.ant : y.v.neto - x.v.neto))
    const sitOpts = [['', `Todas (${all.length})`]].concat(SIT_ORDER.map((k) => [k, `${SIT[k].label} (${cuenta(k).length})`]))
    const terCols = codes.length + 3 + (pairs.length > 1 ? 1 : 0)
    const terHead = pairs.map((p) => `<th class="n">${ACCOUNTS[p.deuda]}<small>${p.deuda}</small></th><th class="n">${ACCOUNTS[p.ant]}<small>${p.ant}</small></th>`).join('') + '<th class="n">Deuda neta</th>'
    const terRow = (a) =>
      U.goRow(
        { emp: a.emp, rut: a.rut },
        `<td>${esc(a.name)}<small>${esc(a.rut)}</small></td>${u.emp ? '' : `<td>${esc(a.emp)}</td>`}<td>${a.sit.map(pill).join(' ')}</td>${pairs.map((p) => `<td class="n">${amt(a.v[p.deuda])}</td><td class="n">${amt(a.v[p.ant])}</td>`).join('')}<td class="n"><b>${amt(
          u.ver ? a.v[u.ver] : a.v.neto,
        )}</b></td>`,
        { title: 'Ver documentos del tercero' },
      )
    const sitInfo = u.sit ? `<p class="note">${esc(SIT[u.sit].hint)}.</p>` : ''
    const porTercero = U.card(
      { title: 'Análisis por tercero', sub: 'Por empresa y RUT: un anticipo solo rebaja la deuda de la misma empresa · clic para ver documentos' },
      U.bar([
        U.field('Situación', U.select('sit', u.sit, sitOpts, { all: null }), '1 1 260px'),
        U.field('Buscar tercero o RUT', U.input('q', u.q, { placeholder: 'Ej: Copec o 99520000' }), '1 1 240px'),
        U.field('Ordenar', U.seg('order', u.order, [['neto', 'Deuda neta'], ['ant', 'Anticipo'], ['az', 'A–Z']], 'Ordenar')),
      ]) +
        sitInfo +
        `<div class="tbox" style="margin-top:12px"><table class="ap" style="min-width:${pairs.length > 1 ? 1250 : 900}px"><thead><tr><th>Tercero</th>${u.emp ? '' : '<th>Empresa</th>'}<th>Situación</th>${terHead}</tr></thead><tbody>${
          list.length ? list.map(terRow).join('') : U.emptyRow(terCols + (u.emp ? 0 : 1), 'Ningún tercero coincide con estos filtros')
        }</tbody></table></div>`,
    )

    // ----- antigüedad -----
    const ag = aging(rows, corte, u.base)
    const dT = DEUDA.filter((c) => codes.includes(c)).reduce((s, c) => {
      TRAMOS.forEach((t) => (s[t.k] += ag[c][t.k]))
      s.t += ag[c].t
      return s
    }, zeroT())
    const agRow = (c, tramos) =>
      U.goRow({ ...empF, cta: c }, `<td><span class="pill">${c}</span> ${ACCOUNTS[c]}</td><td class="n">${ag[c].n}</td>${tramos.map((t) => `<td class="n">${amt(ag[c][t.k])}</td>`).join('')}<td class="n"><b>${amt(ag[c].t)}</b></td>`)
    const antig = U.card(
      { title: 'Antigüedad de la deuda documentada', sub: 'Días al corte ' + F.fecha(corte) + ' desde ' + (u.base === 'venc' ? 'el vencimiento' : 'la emisión') },
      U.stackBar(
        TRAMOS.map((t) => ({ v: dT[t.k], color: t.color, title: t.label + ': ' + F.money(dT[t.k]) })),
        { big: true, label: 'Distribución de la deuda por tramo' },
      ) +
        U.legend(TRAMOS.map((t) => ({ color: t.color, label: t.label, value: F.money(dT[t.k]), sub: F.pct(dT[t.k], dT.t) }))) +
        `<div class="scroll" style="margin-top:14px"><table style="min-width:900px"><thead><tr><th>Cuenta</th><th class="n">Docs</th>${TRAMOS.map((t) => `<th class="n">${t.label}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>${DEUDA.filter((c) => codes.includes(c))
          .map((c) => agRow(c, TRAMOS))
          .join('')}</tbody></table></div>`,
    )
    const antigAnt = U.card(
      { title: 'Antigüedad de los anticipos', sub: 'Días desde que se entregó el anticipo (fecha de emisión) · un anticipo antiguo sin documento es prioridad para cobrar o reclasificar' },
      `<div class="scroll"><table style="min-width:820px"><thead><tr><th>Cuenta</th><th class="n">Docs</th>${TRAMOS_ANT.map((t) => `<th class="n">${t.label}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>${ANT.filter((c) => codes.includes(c))
        .map((c) => agRow(c, TRAMOS_ANT))
        .join('')}</tbody></table></div>`,
    )

    return `<div class="wrap">
      ${missing.length ? `<div class="card note-warn" role="status">Falta cargar: ${missing.map((c) => `<b>${c} ${ACCOUNTS[c]}</b>`).join(', ')}. El neteo considera solo las cuentas cargadas.</div>` : ''}
      ${U.bar([
        U.field('Empresa', U.select('emp', u.emp, U.opts(emps), { all: 'Todas las empresas' }), '1 1 280px'),
        U.field('Ver', U.seg('ver', u.ver, [['', 'Todo'], ['prov', 'Proveedores'], ['hon', 'Honorarios']], 'Ver')),
        U.field('Antigüedad de la deuda desde', U.seg('base', u.base, [['venc', 'Vencimiento'], ['emi', 'Emisión']], 'Antigüedad de la deuda desde')),
      ])}
      ${U.kpis([
        U.kpi('Deuda documentada', F.money(tot.deuda), pairs.map((p) => `${p.label} ${F.money(tot[p.deuda])}`).join(' · ')),
        U.kpi('Anticipos entregados', F.money(tot.ant), pairs.map((p) => `${p.label} ${F.money(tot[p.ant])}`).join(' · ')),
        U.kpi('Deuda neta', F.money(tot.neto), 'Vencida ' + F.money(vencida) + ' (' + F.pct(vencida, tot.deuda) + ' de la deuda)', tot.neto < 0 ? 'neg' : undefined),
        U.kpi('Anticipos sin documento', F.money(montoSinDoc), `${F.int(sinDoc.length)} terceros · solicitar documento` + (montoReclas > EPS ? ` · ${F.money(montoReclas)} a revisar clasificación` : ''), 'warn'),
      ])}
      ${neteo}
      ${porTercero}
      ${porEmp}
      ${antig}
      ${antigAnt}
    </div>`
  }

  MDA.registerModule({
    id: 'proveedores',
    label: 'Análisis Proveedores',
    section: 'CONTABILIDAD',
    hint: 'Sube por separado los Excel de cuenta corriente de Manager: 210401 Proveedores, 110702 Anticipo proveedores, 210302 Honorarios por pagar y 110707 Anticipo honorarios. Cada archivo reemplaza solo su cuenta.',
    upload: 'accounts',
    accounts: ACCOUNTS,
    accountOf: (r) => r.cta,
    withAccount: (r, cta) => ({ ...r, cta }),
    parse,
    calc: { CODES, PAIRS, TRAMOS, TRAMOS_ANT, detectAccount, monto, dias, tramo, tramoAnt, aging, deudaVencida, sumar, porEmpresa, situaciones, terceros },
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
      const cortes = new Set(CODES.filter((a) => c[a]).map((a) => c[a].corte))
      return {
        ok: CODES.every((a) => c[a]) && cortes.size === 1,
        html:
          'Última actualización · ' +
          CODES.map((a) => `${a}: ${c[a] ? `<b${cortes.size > 1 ? ' class="warn"' : ''}>corte ${F.fecha(c[a].corte)}</b>` : '<b class="warn">sin cargar</b>'}`).join(' · ') +
          ` · ${F.int(meta.n)} registros` +
          (cortes.size > 1 ? ' · <b class="warn">las cuentas tienen cortes distintos</b>' : ''),
      }
    },
    report: { init: () => ({ emp: '', ver: '', base: 'venc', sit: '', q: '', order: 'neto' }), render },
    base: {
      prep: (rows, meta) => rows.map((r) => ({ ...r, dias: r.fv ? F.dayNumber(meta.corte) - F.dayNumber(r.fv) : null })),
      filters: [
        { type: 'select', name: 'cta', label: 'Cuenta', flex: '1 1 220px', options: (rows) => CODES.filter((c) => rows.some((r) => r.cta === c)).map((c) => [c, c + ' · ' + ACCOUNTS[c]]) },
        { type: 'select', name: 'emp', label: 'Empresa', flex: '1 1 240px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.emp))) },
        { type: 'text', name: 'rut', label: 'RUT', flex: '1 1 150px', placeholder: '76016153-5' },
        { type: 'text', name: 'prov', label: 'Proveedor', flex: '1 1 220px', placeholder: 'Nombre', suggest: (r) => r.prov },
        { type: 'select', name: 'doc', label: 'Tipo de documento', flex: '0 1 160px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.doc))) },
        { type: 'text', name: 'num', label: 'N° documento', flex: '0 1 140px' },
        { type: 'choice', name: 'dk', label: 'Fecha según', flex: '0 1 150px', choices: [['fe', 'Emisión'], ['fv', 'Vencimiento']] },
        { type: 'date', name: 'd1', label: 'Desde', flex: '0 1 160px' },
        { type: 'date', name: 'd2', label: 'Hasta', flex: '0 1 160px' },
      ],
      match: (r, f) =>
        (!f.cta || r.cta === f.cta) &&
        (!f.emp || r.emp === f.emp) &&
        F.rutContains(r.rut, f.rut) &&
        F.contains(r.prov, f.prov) &&
        (!f.doc || r.doc === f.doc) &&
        F.contains(r.num, f.num) &&
        F.inRange(f.dk === 'fv' ? r.fv : r.fe, f.d1, f.d2),
      count: (rows) => F.int(rows.length) + ' documentos · saldo ' + F.money(rows.reduce((s, r) => s + r.saldo, 0)),
      minWidth: 1600,
      defaultSort: { key: 'fv', dir: 1 },
      columns: [
        { key: 'cta', label: 'Cuenta', cell: (r) => `<span class="pill" title="${esc(ACCOUNTS[r.cta] || '')}">${esc(r.cta)}</span>` },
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
        { key: 'ref', label: 'Referencia', wrap: true },
      ],
    },
  })
})((window.MDA = window.MDA || {}))
