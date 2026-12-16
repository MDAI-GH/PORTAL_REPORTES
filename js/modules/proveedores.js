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
    const monto = { cruzar: { prov: 0, hon: 0 }, sindoc: { prov: 0, hon: 0 }, reclas: { prov: 0, hon: 0 } }
    for (const p of PAIRS) {
      const other = PAIRS.find((x) => x !== p)
      const ant = v[p.ant] > EPS
      if (ant && v[p.deuda] > EPS) {
        s.add('cruzar')
        monto.cruzar[p.k] += v[p.ant]
      }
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


  // ---------- gráficos (HTML/CSS; cada marca tiene title y el detalle vive en las tablas de abajo) ----------
  /** Monto abreviado para etiquetas de gráficos: $2.532 MM · $914 mil · $4.000 */
  function mm(v) {
    const a = Math.abs(v)
    const sg = v < 0 ? '-' : ''
    if (a >= 1e6) return sg + '$' + (a / 1e6).toLocaleString('es-CL', { maximumFractionDigits: a < 1e7 ? 1 : 0 }) + ' MM'
    if (a >= 1e3) return sg + '$' + Math.round(a / 1e3).toLocaleString('es-CL') + ' mil'
    return F.money(v)
  }
  const AP_COLORS = { cruzar: 'var(--ap-cruzar, #4f7bc7)', sindoc: 'var(--ap-sindoc, #c2410c)', reclas: 'var(--ap-reclas, #e39b4f)' }

  /** Cobertura: por naturaleza, la deuda documentada dividida en cubierto con anticipos + deuda neta. */
  function chartCobertura(tot, pairs) {
    // cada fila es un medidor propio (0–100 % de su deuda): proveedores y honorarios difieren en órdenes de magnitud
    const row = (p, total) => {
      const d = Math.max(0, total ? tot.deuda : tot[p.deuda])
      const a = Math.max(0, total ? tot.ant : tot[p.ant])
      const max = Math.max(d, a, 1)
      const cub = Math.min(a, d)
      const neto = d - cub
      const exceso = a - cub
      const w = (v) => (v / max) * 100
      const t = `${total ? 'Total' : p.label}: deuda ${F.money(d)} · cubierto con anticipos ${F.money(cub)} (${F.pct(cub, d)}) · deuda neta ${F.money(d - a)}`
      return `<div class="ap-mrow" title="${esc(t)}">
        <div class="ap-mname"><b>${total ? 'Total' : p.label}</b><small>${total ? 'deuda − anticipos' : p.deuda + ' − ' + p.ant}</small></div>
        <div class="ap-mbar" role="img" aria-label="${esc(t)}">
          ${cub > EPS ? `<i class="ap-cub" style="width:${w(cub)}%"></i>` : ''}${neto > EPS ? `<i class="ap-net" style="width:${w(neto)}%"></i>` : ''}${exceso > EPS ? `<i class="ap-exc" style="width:${w(exceso)}%"></i>` : ''}
        </div>
        <div class="ap-mval"><b>${mm(d - a)}</b><small>${d > EPS ? F.pct(cub, d) + ' cubierto' : 'sin deuda'}</small></div>
      </div>`
    }
    const exc = pairs.some((p) => tot[p.ant] > tot[p.deuda] + EPS) || tot.ant > tot.deuda + EPS
    return U.card(
      { title: 'Cobertura de la deuda con anticipos', sub: 'Cada barra es el 100 % de la deuda documentada: cuánto ya está pagado con anticipos y cuánto queda por pagar' },
      `<div class="ap-meter">${pairs.map((p) => row(p)).join('')}${pairs.length > 1 ? `<div class="ap-mtot">${row(pairs[0], true)}</div>` : ''}</div>` +
        U.legend([
          { color: 'var(--ap-cub, #c3d2ec)', label: 'Cubierto con anticipos' },
          { color: 'var(--ap-net, #4f7bc7)', label: 'Deuda neta por pagar' },
          ...(exc ? [{ color: 'var(--ap-sindoc, #c2410c)', label: 'Anticipos que exceden la deuda' }] : []),
        ]),
    )
  }

  /** Estado de los anticipos: barra segmentada alta + lista con monto, terceros y acción. */
  function chartAnticipos(st) {
    const parts = [
      { k: 'cruzar', label: 'Por aplicar', act: 'Tienen documento: aplicar el anticipo contra la factura o boleta' },
      { k: 'sindoc', label: 'Sin documento', act: 'Solicitar el documento tributario al tercero' },
      { k: 'reclas', label: 'Revisar clasificación', act: 'El documento está en la otra cuenta: reclasificar' },
    ].map((x) => ({ ...x, v: st[x.k].v, n: st[x.k].n }))
    const total = parts.reduce((s, x) => s + x.v, 0)
    if (total < EPS) return U.card({ title: 'Estado de los anticipos entregados' }, '<p class="note">No hay anticipos con saldo para estos filtros.</p>')
    const bar = `<div class="ap-tall" role="img" aria-label="${esc('Anticipos: ' + parts.map((x) => `${x.label} ${F.money(x.v)} (${F.pct(x.v, total)})`).join(', '))}">${parts
      .filter((x) => x.v > EPS)
      .map((x) => {
        const sh = x.v / total
        return `<div style="flex:${sh} 1 0;background:${AP_COLORS[x.k]}" title="${esc(`${x.label}: ${F.money(x.v)} · ${F.pct(x.v, total)} · ${x.n} terceros`)}">${sh > 0.12 ? `<span>${F.pct(x.v, total)}</span>` : ''}</div>`
      })
      .join('')}</div>`
    const list = parts
      .map(
        (x) => `<button type="button" class="ap-li" data-k="sit" data-v="${x.k}" title="Filtrar el Análisis por tercero (al final)">
          <i style="background:${AP_COLORS[x.k]}"></i><span><b>${x.label}</b><small>${esc(x.act)}</small></span><span class="ap-li-v"><b>${F.money(x.v)}</b><small>${F.int(x.n)} terceros</small></span></button>`,
      )
      .join('')
    return U.card({ title: 'Estado de los anticipos entregados', sub: F.money(total) + ' en anticipos · clic en un estado para filtrar el análisis por tercero' }, bar + `<div class="ap-list">${list}</div>`)
  }

  /** Barras horizontales ordenadas (una sola tonalidad), con el monto al final de la barra. */
  function chartRanking({ title, sub, items, color, empty }) {
    if (!items.length) return U.card({ title, sub }, `<p class="note">${empty}</p>`)
    const max = Math.max(...items.map((x) => x.v), 1)
    return U.card(
      { title, sub },
      `<div class="ap-rank">${items
        .map(
          (x) => `<button type="button" class="ap-rrow" data-go="${U.json(x.go)}" title="${esc(x.title)}">
            <span class="ap-rname">${esc(x.name)}<small>${esc(x.sub)}</small></span>
            <span class="ap-trk"><i style="left:0;width:${(x.v / max) * 100}%;background:${color}"></i><b style="left:calc(${(x.v / max) * 100}% + 6px)">${mm(x.v)}</b></span></button>`,
        )
        .join('')}</div>`,
    )
  }

  /** Barras divergentes desde cero: deuda neta (azul, a la derecha) o anticipos mayores que la deuda (naranjo, a la izquierda). */
  function chartEmpresas(byEmp, key, limit = 12) {
    const list = byEmp.filter((a) => Math.abs(a.v[key]) > EPS).sort((x, y) => Math.abs(y.v[key]) - Math.abs(x.v[key]))
    const top = list.slice(0, limit).sort((x, y) => y.v[key] - x.v[key])
    if (!top.length) return ''
    // una sola escala: el cero queda donde corresponde según el mayor negativo y el mayor positivo
    const negMax = Math.max(0, ...top.map((a) => -a.v[key]))
    const posMax = Math.max(0, ...top.map((a) => a.v[key]))
    const span = negMax + posMax || 1
    const z = (negMax / span) * 100
    const hasNeg = negMax > EPS
    const rest = list.length - top.length
    const row = (a) => {
      const v = a.v[key]
      const w = (Math.abs(v) / span) * 100
      const t = `${a.k}: deuda ${F.money(a.v.deuda)} · anticipos ${F.money(a.v.ant)} · deuda neta ${F.money(v)}`
      const mark =
        v >= 0
          ? `<i class="pos" style="left:${z}%;width:${w}%"></i><b style="left:calc(${z + w}% + 6px)">${mm(v)}</b>`
          : `<i class="neg" style="left:${z - w}%;width:${w}%"></i><b style="right:calc(${100 - z + w}% + 6px)">${mm(v)}</b>`
      return `<button type="button" class="ap-drow" data-go="${U.json({ emp: a.k })}" title="${esc(t)}">
        <span class="ap-rname">${esc(a.k)}</span><span class="ap-trk${hasNeg ? ' both' : ''}"><u style="left:${z}%"></u>${mark}</span></button>`
    }
    return U.card(
      {
        title: 'Deuda neta por empresa',
        sub: `${top.length} empresas con mayor saldo neto${rest > 0 ? ` · ${rest} más en Neteo por empresa (al final)` : ''} · clic para ver documentos`,
      },
      `<div class="ap-div">${top.map(row).join('')}</div>` +
        U.legend([
          { color: 'var(--ap-net, #4f7bc7)', label: 'Deuda neta por pagar' },
          ...(hasNeg ? [{ color: 'var(--ap-sindoc, #c2410c)', label: 'Anticipos mayores que la deuda (revisar)' }] : []),
        ]),
    )
  }

  /** Agrupa los terceros (empresa + RUT) por RUT para los rankings. */
  function porRut(list, val) {
    const m = new Map()
    for (const a of list) {
      const v = val(a)
      if (Math.abs(v) < EPS) continue
      let g = m.get(a.rut)
      if (!g) m.set(a.rut, (g = { rut: a.rut, name: a.name, v: 0, emps: new Set() }))
      g.v += v
      g.emps.add(a.emp)
    }
    return [...m.values()]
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
    const cuenta = (sit) => all.filter((a) => a.sit.includes(sit) && (sit in AP_COLORS ? enVista(a, sit) > EPS : true))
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


    // ----- gráficos de situación y resultado -----
    const estado = Object.fromEntries(['cruzar', 'sindoc', 'reclas'].map((k) => [k, { v: cuenta(k).reduce((x, a) => x + enVista(a, k), 0), n: cuenta(k).length }]))
    const netoDe = (a) => (u.ver ? a.v[u.ver] : a.v.neto)
    const rkItem = (g, title) => ({
      name: g.name,
      sub: g.rut + (g.emps.size > 1 ? ` · ${g.emps.size} empresas` : ` · ${[...g.emps][0]}`),
      v: g.v,
      go: g.emps.size === 1 ? { emp: [...g.emps][0], rut: g.rut } : { rut: g.rut },
      title: `${g.name} (${g.rut}): ${title} ${F.money(g.v)} · ${[...g.emps].join(', ')}`,
    })
    const topDeuda = porRut(all, netoDe)
      .filter((g) => g.v > EPS)
      .sort((x, y) => y.v - x.v)
      .slice(0, 10)
      .map((g) => rkItem(g, 'deuda neta'))
    const topSinDoc = porRut(sinDoc, (a) => enVista(a, 'sindoc'))
      .sort((x, y) => y.v - x.v)
      .slice(0, 10)
      .map((g) => rkItem(g, 'anticipo sin documento'))
    const graficos = `<div class="two">${chartCobertura(tot, pairs)}${chartAnticipos(estado)}</div>
      <div class="two">${chartRanking({
        title: 'Mayores deudas netas por tercero',
        sub: 'Top 10 · deuda − anticipos · clic para ver documentos',
        items: topDeuda,
        color: 'var(--ap-net, #4f7bc7)',
        empty: 'Sin deuda neta para estos filtros.',
      })}${chartRanking({
        title: 'Anticipos sin documento: a quién pedirlo',
        sub: 'Top 10 · anticipos sin factura ni boleta registrada · clic para ver documentos',
        items: topSinDoc,
        color: 'var(--ap-sindoc, #c2410c)',
        empty: 'No hay anticipos sin documento para estos filtros.',
      })}</div>
      ${u.emp ? '' : chartEmpresas(byEmp, u.ver || 'neto')}`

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
      ${graficos}
      ${neteo}
      ${antig}
      ${antigAnt}
      <h2 class="ap-sec">Tablas de análisis</h2>
      ${porTercero}
      ${porEmp}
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
