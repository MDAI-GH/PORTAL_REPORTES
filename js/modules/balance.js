/*
 * Finanzas › Balance Inmobiliario: estado financiero y de construcción de cada proyecto al cierre
 * de cada mes (Excel "AAAA_MM_Balance_Inmobiliario_MDA_Bancos.xlsx", hoja "Balance Inmobiliario").
 * Cada archivo es un cierre; los cierres se acumulan en un histórico (un mes nuevo reemplaza solo
 * ese mes). Las columnas se leen por su encabezado (grupo › título › subtítulo), así que un socio
 * nuevo en "Estructura Societaria" o una columna desplazada no rompen la lectura.
 * Montos en UF; avances y porcentajes como fracción (0–1).
 */
;(function (MDA) {
  const { X, F, U, Charts } = MDA
  const { esc } = U
  const { txt, num, toIso } = X

  const norm = (s) =>
    String(s ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()

  /** Campos del Excel: [clave, etiqueta (como en el Excel), tipo, ¿coincide?(grupo, título, subtítulo)] */
  const has = (a, b) => a.startsWith(b)
  const FIELDS = [
    ['proy', 'Nombre Proyecto', 'text', (g, t) => has(t, 'nombre proyecto')],
    ['inm', 'Inmobiliaria', 'text', (g, t) => t === 'inmobiliaria'],
    ['rut', 'RUT', 'text', (g, t) => t === 'rut'],
    ['dir', 'Dirección', 'text', (g, t, s) => has(t, 'direccion') && has(s, 'direccion')],
    ['comuna', 'Comuna', 'text', (g, t, s) => s === 'comuna'],
    ['ciudad', 'Ciudad', 'text', (g, t, s) => s === 'ciudad'],
    ['region', 'Región', 'text', (g, t, s) => s === 'region'],
    ['tipo', 'Tipo Proyecto', 'text', (g, t, s) => has(s, 'tipo proyecto')],
    // (socios: todas las columnas de "Estructura Societaria")
    ['ingTot', 'Ingresos Totales Proyectados (UF)', 'uf', (g, t) => has(t, 'ingresos totales proyectados')],
    ['unid', 'N° Unidades principales', 'int', (g, t) => has(t, 'n° unidades') || has(t, 'no unidades') || has(t, 'n unidades')],
    ['estado', 'Estado Proyecto', 'text', (g, t) => has(t, 'estado proyecto')],
    ['avFis', 'Avance Físico de Obra (%)', 'pct', (g, t) => has(t, 'avance fisico')],
    ['avFin', 'Avance Financiero Obra (%)', 'pct', (g, t) => has(t, 'avance financiero')],
    ['banco', 'Banco', 'text', (g, t) => t === 'banco'],
    ['linea', 'Línea Aprobada (UF)', 'uf', (g, t) => has(t, 'linea aprobada')],
    ['deuda', 'Deuda Vigente (UF)', 'uf', (g, t) => has(t, 'deuda vigente')],
    ['deudaTer', 'Deuda Terreno (UF)', 'uf', (g, t) => has(t, 'deuda terreno')],
    ['deudaCon', 'Deuda Construcción (UF)', 'uf', (g, t) => has(t, 'deuda construccion')],
    ['desUn', 'Unidades Desistidas (Un.)', 'int', (g, t, s) => has(t, 'unidades desistidas') && has(s, 'un')],
    ['desPct', 'Unidades Desistidas (%)', 'pct', (g, t, s) => has(t, 'unidades desistidas') && s === '%'],
    ['promUn', 'Promesadas netas (Un.)', 'int', (g, t, s) => has(t, 'promesadas netas') && has(s, 'un')],
    ['promPct', 'Promesadas netas (% Venta)', 'pct', (g, t, s) => has(t, 'promesadas netas') && has(s, '% venta')],
    ['promUF', 'Promesadas netas (UF IVA incl.)', 'uf', (g, t, s) => has(t, 'promesadas netas') && has(s, 'uf')],
    ['promProm', 'Promesadas netas (Promedio a la fecha)', 'dec', (g, t, s) => has(t, 'promesadas netas') && has(s, 'promedio')],
    ['escUn', 'Escrituradas (Un.)', 'int', (g, t, s) => has(t, 'escrituradas') && has(s, 'un')],
    ['escUF', 'Escrituradas (UF IVA incl.)', 'uf', (g, t, s) => has(t, 'escrituradas') && has(s, 'uf')],
    ['venUn', 'Ventas totales (Un.)', 'int', (g, t, s) => has(t, 'ventas totales') && has(s, 'un')],
    ['venUF', 'Ventas totales (UF IVA incl.)', 'uf', (g, t, s) => has(t, 'ventas totales') && has(s, 'uf')],
    ['recaud', 'Recaudado (UF)', 'uf', (g, t) => has(t, 'recaudado')],
    ['porRec', 'Por recuperar (UF)', 'uf', (g, t) => has(t, 'por recuperar')],
    ['dispUn', 'Disponible Unidades (Un.)', 'int', (g, t) => has(g, 'disponible') && has(t, 'unidades')],
    ['dispUF', 'Disponible Monto (UF)', 'uf', (g, t) => has(g, 'disponible') && has(t, 'monto')],
    ['costo', 'Total CC y Urban. (UF)', 'uf', (g, t, s) => has(s, 'total cc')],
    ['ini', 'Inicio Obra', 'date', (g, t, s) => has(s, 'inicio obra')],
    ['fin', 'Término Obra', 'date', (g, t, s) => has(s, 'termino obra')],
    ['meses', 'Meses Const.', 'int', (g, t, s) => has(s, 'meses const')],
  ]
  const REQUIRED = ['proy', 'estado', 'deuda', 'promUn', 'escUn', 'venUF']

  /** Mes del cierre a partir del nombre: 2026_11_… · 2026-11 · noviembre 2026. */
  function mesDesdeNombre(name) {
    const s = String(name || '')
    const m = s.match(/(?:^|\D)(20\d{2})[_\-. ]?(0[1-9]|1[0-2])(?!\d)/)
    if (m) return m[1] + '-' + m[2]
    const c = MDA.corteDesdeNombre ? MDA.corteDesdeNombre(s) : null
    return c ? c.slice(0, 7) : ''
  }

  /** Encabezados de 3 niveles con celdas combinadas extendidas: [{ g, t, s }] por columna. */
  function headers(ws, grid, hr) {
    const rows = [hr - 1, hr, hr + 1].map((r) => (grid[r] || []).slice())
    for (const mg of ws['!merges'] || []) {
      for (let r = mg.s.r; r <= mg.e.r; r++) {
        const k = r - (hr - 1)
        if (k < 0 || k > 2) continue
        const v = (grid[mg.s.r] || [])[mg.s.c]
        for (let c = mg.s.c; c <= mg.e.c; c++) if (rows[k][c] == null || rows[k][c] === '') rows[k][c] = v
      }
    }
    const n = Math.max(...rows.map((r) => r.length))
    // el grupo (fila superior) se extiende hasta la siguiente columna vacía de separación
    // y, si las celdas no vienen combinadas, el título pasa a las subcolumnas contiguas (UF, %, …)
    let g = ''
    let lastT = ''
    const out = []
    for (let c = 0; c < n; c++) {
      const top = norm(rows[0][c])
      let t = norm(rows[1][c])
      const s = norm(rows[2][c])
      if (top) g = top
      else if (!t && !s) g = ''
      if (!t && s && lastT) t = lastT
      lastT = t || s ? t : ''
      out.push({ g, t, s, raw: String(rows[2][c] ?? '').trim() })
    }
    return out
  }

  function parse(wb, fileName = '') {
    const sn = wb.SheetNames.find((n) => /balance\s*inmobiliario/i.test(n)) || wb.SheetNames[0]
    const grid = X.sheetGrid(wb, sn)
    const hr = grid.findIndex((r) => (r || []).some((v) => norm(v) === 'nombre proyecto'))
    if (hr < 1) throw new X.ParseError('No se encontró la fila de encabezados (“Nombre Proyecto”) en la hoja “' + sn + '”.')
    const H = headers(wb.Sheets[sn], grid, hr)
    const idx = {}
    for (const [k, , , ok] of FIELDS) {
      const i = H.findIndex((h) => ok(h.g, h.t, h.s))
      if (i >= 0) idx[k] = i
    }
    const missing = REQUIRED.filter((k) => idx[k] == null).map((k) => FIELDS.find((f) => f[0] === k)[1])
    if (missing.length) throw new X.ParseError('Faltan columnas en el Balance: ' + missing.join(', ') + '.')
    const socios = H.map((h, i) => [h, i]).filter(([h]) => has(h.t, 'estructura societaria') && h.raw)
    const mes = mesDesdeNombre(fileName)
    if (!mes) throw new X.ParseError('No se reconoce el mes del cierre en el nombre del archivo. Usa el formato AAAA_MM_Balance_Inmobiliario….xlsx (por ejemplo 2026_11_…).')
    const rows = []
    for (let r = hr + 2; r < grid.length; r++) {
      const row = grid[r] || []
      const proy = txt(row[idx.proy])
      if (!proy || /^total/i.test(proy)) continue
      const o = { mes, pos: rows.length + 1 }
      for (const [k, , type] of FIELDS) {
        if (idx[k] == null) continue
        const v = row[idx[k]]
        o[k] = type === 'text' ? txt(v) : type === 'date' ? toIso(v) : v === '' || v == null ? null : num(v)
      }
      o.proy = proy
      o.soc = Object.fromEntries(socios.map(([h, i]) => [h.raw, num(row[i])]))
      rows.push(o)
    }
    if (!rows.length) throw new X.ParseError('El Balance no tiene proyectos.')
    const t = (k) => rows.reduce((s, x) => s + (x[k] || 0), 0)
    return {
      rows,
      corteSugerido: mes,
      resumen: `Cierre ${F.mesLargo(mes)} · ${rows.length} proyectos · ventas UF ${F.int(t('venUF'))} · deuda UF ${F.int(t('deuda'))}`,
    }
  }

  /** Un archivo = un cierre: los meses que llegan reemplazan a los guardados. */
  function merge(old, add) {
    const meses = new Set(add.map((r) => r.mes))
    const out = old.filter((r) => !meses.has(r.mes))
    // si llegan dos archivos del mismo mes, queda el último de la lista
    const last = new Map()
    add.forEach((r) => last.set(r.mes, r.__f))
    return out.concat(add.filter((r) => last.get(r.mes) === r.__f)).sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : a.pos - b.pos))
  }

  // ---------- cálculos ----------
  const SUMS = ['ingTot', 'unid', 'linea', 'deuda', 'deudaTer', 'deudaCon', 'desUn', 'promUn', 'promUF', 'escUn', 'escUF', 'venUn', 'venUF', 'recaud', 'porRec', 'dispUn', 'dispUF', 'costo']
  const mesesDe = (rows) => F.uniq(rows.map((r) => r.mes)).sort()
  /** Totales de un mes (opcionalmente de un proyecto). */
  function totalMes(rows, mes, proy) {
    const t = Object.fromEntries(SUMS.map((k) => [k, 0]))
    t.n = 0
    for (const r of rows) {
      if (r.mes !== mes || (proy && r.proy !== proy)) continue
      for (const k of SUMS) t[k] += r[k] || 0
      t.n++
    }
    return t
  }
  /**
   * Flujo del mes (ventas netas y escrituras) = variación contra el cierre anterior, solo con los
   * proyectos que están en ambos cierres (un proyecto que aparece no suma de golpe todo lo acumulado).
   */
  function flujo(rows, mes, prev, proy) {
    const a = new Map(rows.filter((r) => r.mes === prev && (!proy || r.proy === proy)).map((r) => [r.proy, r]))
    const f = { venUn: 0, venUF: 0, escUn: 0, escUF: 0, desUn: 0 }
    for (const r of rows) {
      if (r.mes !== mes || (proy && r.proy !== proy)) continue
      const p = a.get(r.proy)
      if (!p) continue
      for (const k of Object.keys(f)) f[k] += (r[k] || 0) - (p[k] || 0)
    }
    return f
  }
  /** Proyectos en obra: avance físico o financiero bajo 100 % y no cerrados. */
  const enObra = (r) => !/cerrad/i.test(r.estado || '') && ((r.avFis ?? 1) < 0.9995 || (r.avFin ?? 1) < 0.9995)

  // ---------- período ----------
  const addM = (ym, n) => {
    const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1))
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0')
  }
  const QN = (ym) => Math.ceil(+ym.slice(5, 7) / 3)
  /**
   * Opciones de período según los cierres cargados: rápidos (último cierre, 3/6/12 meses, todo),
   * trimestres, años y personalizado.
   */
  function periodos(meses) {
    const last = meses[meses.length - 1]
    if (!last) return []
    const anos = F.uniq(meses.map((m) => m.slice(0, 4))).sort().reverse()
    const qs = F.uniq(meses.map((m) => m.slice(0, 4) + '-' + QN(m))).sort().reverse()
    const rango = (ms) => (ms.length ? `${F.MES[+ms[0].slice(5, 7) - 1]}–${F.MES[+ms[ms.length - 1].slice(5, 7) - 1]}` : '')
    return [
      ['Rápidos', [['u1', `Último cierre (${F.mesCorto(last)})`], ['u3', 'Últimos 3 meses'], ['u6', 'Últimos 6 meses'], ['u12', 'Últimos 12 meses'], ['all', 'Todo el histórico']]],
      [
        'Trimestres',
        qs.map((q) => {
          const [y, n] = q.split('-')
          const ms = meses.filter((m) => m.slice(0, 4) === y && QN(m) === +n)
          return ['q:' + q, `Q${n} ${y}` + (ms.length < 3 ? ` (${rango(ms)})` : '')]
        }),
      ],
      [
        'Años',
        anos.map((y) => {
          const ms = meses.filter((m) => m.slice(0, 4) === y)
          return ['y:' + y, `Año ${y}` + (ms.length < 12 ? ` (${rango(ms)})` : '')]
        }),
      ],
      ['Otro', [['custom', 'Personalizado (desde / hasta)…']]],
    ]
  }
  /**
   * Ventana del período: meses incluidos, cierre final (mes) y cierre base (el último cargado antes
   * del inicio), contra el que se miden las variaciones. serie = base + ventana (para los gráficos).
   */
  function periodo(meses, per, d1, d2) {
    const last = meses[meses.length - 1]
    let win = []
    if (/^u\d+$/.test(per)) {
      const from = addM(last, -(+per.slice(1) - 1))
      win = meses.filter((m) => m >= from)
    } else if (per === 'all') win = meses.slice()
    else if (/^q:\d{4}-[1-4]$/.test(per)) win = meses.filter((m) => m.slice(0, 4) === per.slice(2, 6) && QN(m) === +per.slice(7))
    else if (/^y:\d{4}$/.test(per)) win = meses.filter((m) => m.slice(0, 4) === per.slice(2))
    else if (per === 'custom') {
      const a = meses.includes(d1) ? d1 : meses[Math.max(0, meses.length - 6)]
      const b = meses.includes(d2) ? d2 : last
      win = meses.filter((m) => m >= (a < b ? a : b) && m <= (a < b ? b : a))
    }
    if (!win.length) return periodo(meses, 'u12')
    const base = meses.filter((m) => m < win[0]).pop() || ''
    return { win, mes: win[win.length - 1], cmp: base, serie: base ? [base, ...win] : win, desde: win[0] }
  }

  // ---------- formato ----------
  const uf = (v) => 'UF ' + F.int(v)
  const ufAx = (v) => (Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' M' : Math.abs(v) >= 1e3 ? F.int(v / 1e3) + ' mil' : F.int(v))
  const pct = (v) => (v == null ? '–' : (v * 100).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' %')
  const pctAx = (v) => Math.round(v * 100) + ' %'
  const mesAx = (ym) => F.MES[+ym.slice(5, 7) - 1] + '-' + ym.slice(2, 4)
  const sg = (v, f) => (Math.abs(v) < 0.5 ? '=' : (v > 0 ? '+' : '−') + f(Math.abs(v)))
  const dpp = (v) => (v == null || Math.abs(v) < 0.0005 ? '=' : (v > 0 ? '+' : '−') + (Math.abs(v) * 100).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' pp')
  const C = { a: 'var(--bi-a, #4f7bc7)', b: 'var(--bi-b, #0f8a6c)', neg: 'var(--bi-neg, #c2410c)', ctx: 'var(--bi-ctx, #dbe3ef)' }

  // ---------- informe ----------
  function render(data, u) {
    const all = data.rows
    const meses = U.memo(data, 'meses', () => mesesDe(all))
    const per = periodo(meses, u.per, u.d1, u.d2)
    const { mes, cmp, serie } = per
    // empresa y estado se evalúan con el cierre final del período
    const finMes = all.filter((r) => r.mes === mes)
    const emps = F.uniq(finMes.map((r) => r.inm).filter(Boolean)).sort((a, b) => a.localeCompare(b, 'es'))
    const emp = emps.includes(u.emp) ? u.emp : ''
    const estados = F.uniq(finMes.map((r) => r.estado).filter(Boolean))
    const est = estados.includes(u.est) ? u.est : ''
    const proys = finMes.filter((r) => (!emp || r.inm === emp) && (!est || r.estado === est)).map((r) => r.proy)
    const proy = proys.includes(u.proy) ? u.proy : ''
    const set = new Set(proy ? [proy] : proys)
    const rows = all.filter((r) => set.has(r.proy))
    const T = totalMes(rows, mes)
    const P = cmp ? totalMes(rows, cmp) : null
    const isUF = u.unit !== 'un'
    const vk = (base) => base + (isUF ? 'UF' : 'Un')
    const vf = isUF ? uf : (v) => F.int(v) + ' un.'
    const vAx = isUF ? ufAx : (v) => F.int(v)
    const dl = (k, f) => (P ? `${Math.abs(T[k] - P[k]) < 0.5 ? 'sin cambio' : sg(T[k] - P[k], f)} vs ${F.mesCorto(cmp)}` : 'sin cierre para comparar')
    const fl = cmp ? flujo(rows, mes, cmp) : null

    const perVal = u.per || 'u12'
    const perSel = `<select data-k="per" id="k-per" aria-label="Período">${periodos(meses)
      .map(([g, ops]) => `<optgroup label="${esc(g)}">${ops.map(([v, l]) => `<option value="${esc(v)}"${v === perVal ? ' selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>`)
      .join('')}</select>`
    const mOpts = meses.slice().reverse().map((m) => [m, F.mesLargo(m)])
    const filtros =
      U.bar([
        U.field('Período', perSel, '0 1 240px'),
        ...(perVal === 'custom'
          ? [U.field('Desde', U.select('d1', per.desde, mOpts, { all: null }), '0 1 170px'), U.field('Hasta', U.select('d2', mes, mOpts, { all: null }), '0 1 170px')]
          : []),
        U.field('Empresa', U.select('emp', emp, U.opts(emps), { all: 'Todas las empresas' }), '1 1 230px'),
        U.field('Estado', U.select('est', est, U.opts(estados), { all: 'Todos' }), '0 1 190px'),
        U.field('Proyecto', U.select('proy', proy, U.opts(proys), { all: 'Todos los proyectos' }), '1 1 230px'),
        U.field('Ventas y escrituras en', U.seg('unit', isUF ? 'uf' : 'un', [['uf', 'UF'], ['un', 'Unidades']], 'Ventas y escrituras en')),
      ]) +
      `<p class="bi-per">Período <b>${per.win.length > 1 ? F.mesCorto(per.desde) + ' a ' + F.mesCorto(mes) : F.mesLargo(mes)}</b> (${per.win.length} ${per.win.length === 1 ? 'cierre' : 'cierres'}) · ${
        cmp ? `variaciones contra el cierre de <b>${F.mesLargo(cmp)}</b>` : 'no hay un cierre anterior para comparar'
      } · ${set.size} ${set.size === 1 ? 'proyecto' : 'proyectos'}</p>`

    const perTxt = (v) => (Math.abs(v) < 0.5 ? 'sin cambio en el período' : sg(v, F.int) + ' un. en el período')
    const kpis = U.kpis(
      [
        U.kpi('Ventas totales (UF)', F.int(T.venUF), `${F.int(T.venUn)} un. · ${fl ? perTxt(fl.venUn) : dl('venUF', uf)}`),
        U.kpi('Escrituradas (UF)', F.int(T.escUF), `${F.int(T.escUn)} un. · ${fl ? perTxt(fl.escUn) : dl('escUF', uf)}`),
        U.kpi('Promesas por escriturar (UF)', F.int(T.promUF), `${F.int(T.promUn)} un. · ${dl('promUn', (v) => F.int(v) + ' un.')}`),
        U.kpi('Deuda vigente (UF)', F.int(T.deuda), `${dl('deuda', uf)} · ${F.pct(T.deuda, T.linea)} de la línea aprobada`, P && T.deuda > P.deuda + 0.5 ? 'warn' : undefined),
        U.kpi('Recaudado (UF)', F.int(T.recaud), `Por recuperar ${uf(T.porRec)}`),
        U.kpi('Stock disponible', F.int(T.dispUn) + ' un.', `${uf(T.dispUF)} · ${dl('dispUn', (v) => F.int(v) + ' un.')}`),
      ],
      true,
    )

    // 1) ventas netas y escrituras de cada mes (variación contra el cierre anterior)
    const flM = serie.slice(1).map((m, i) => flujo(rows, m, serie[i]))
    const g1 = U.card(
      { title: 'Ventas netas y escrituras por mes', sub: 'Variación contra el cierre anterior · ventas netas = promesas nuevas − desistimientos' },
      serie.length > 1
        ? Charts.columns({
            labels: serie.slice(1).map(mesAx),
            series: [
              { name: 'Ventas netas del mes', color: C.a, values: flM.map((f) => f[vk('ven')]) },
              { name: 'Escrituras del mes', color: C.b, values: flM.map((f) => f[vk('esc')]) },
            ],
            fmt: vf,
            axisFmt: vAx,
            width: 540,
            height: 250,
            showLast: false,
            label: 'Ventas netas y escrituras por mes',
          }) +
          Charts.legend([{ name: 'Ventas netas del mes', color: C.a }, { name: 'Escrituras del mes', color: C.b }]) +
          `<p class="note">${flM.length > 1 ? 'Total del período' : F.mesLargo(mes)}: ventas netas <b>${vf(flM.reduce((x, f) => x + f[vk('ven')], 0))}</b> · escrituras <b>${vf(flM.reduce((x, f) => x + f[vk('esc')], 0))}</b> · desistimientos ${F.int(flM.reduce((x, f) => x + f.desUn, 0))} un.</p>`
        : '<p class="note">Se necesitan al menos dos cierres.</p>',
    )

    // 2) cartera: promesas por escriturar y stock disponible (unidades)
    const tm = serie.map((m) => totalMes(rows, m))
    const g2 = U.card(
      { title: 'Promesas por escriturar y stock disponible', sub: 'Unidades al cierre de cada mes' },
      Charts.lines({
        labels: serie.map(mesAx),
        series: [
          { name: 'Promesas por escriturar', color: C.a, values: tm.map((t) => t.promUn) },
          { name: 'Stock disponible', color: C.b, values: tm.map((t) => t.dispUn) },
        ],
        min: 0,
        fmt: (v) => F.int(v) + ' un.',
        axisFmt: (v) => F.int(v),
        width: 540,
        height: 250,
        label: 'Promesas por escriturar y stock disponible',
      }) + Charts.legend([{ name: 'Promesas por escriturar', color: C.a, line: true }, { name: 'Stock disponible', color: C.b, line: true }]),
    )

    // 3) deuda vigente por mes (terreno + construcción)
    const g3 = U.card(
      { title: 'Deuda vigente por mes', sub: 'Deuda terreno + deuda construcción al cierre (UF)' },
      Charts.columns({
        labels: serie.map(mesAx),
        series: [
          { name: 'Deuda terreno', color: C.a, values: tm.map((t) => t.deudaTer) },
          { name: 'Deuda construcción', color: C.b, values: tm.map((t) => t.deudaCon) },
        ],
        stacked: true,
        fmt: uf,
        axisFmt: ufAx,
        width: 540,
        height: 250,
        label: 'Deuda vigente por mes',
      }) + Charts.legend([{ name: 'Deuda terreno', color: C.a }, { name: 'Deuda construcción', color: C.b }]),
    )

    // 4) variación de deuda por proyecto entre los cierres comparados
    const byP = (m) => new Map(rows.filter((r) => r.mes === m).map((r) => [r.proy, r]))
    const A = byP(mes)
    const Bm = cmp ? byP(cmp) : new Map()
    const vars = (ref) => {
      const Bx = byP(ref)
      return [...A.values()]
        .map((r) => ({ name: r.proy, v: (r.deuda || 0) - ((Bx.get(r.proy) || {}).deuda || 0), r, p: Bx.get(r.proy) }))
        .filter((a) => Math.abs(a.v) >= 0.5)
        .sort((x, y) => y.v - x.v)
    }
    let refD = cmp
    let varDeuda = cmp ? vars(cmp) : []
    let nota = ''
    if (cmp && !varDeuda.length && meses[0] < cmp) {
      refD = meses[0]
      varDeuda = vars(refD)
      nota = `<p class="note">La deuda no cambió entre ${F.mesLargo(cmp)} y ${F.mesLargo(mes)}; se muestra la variación desde el primer cierre cargado (${F.mesLargo(refD)}).</p>`
    }
    const g4 = U.card(
      { title: 'Variación de deuda por proyecto', sub: refD ? `${F.mesLargo(refD)} → ${F.mesLargo(mes)} · aumento en azul, disminución en naranjo` : 'Sin cierre para comparar' },
      nota +
        (varDeuda.length
          ? Charts.diverging(
              varDeuda.map((a) => ({
                name: a.name,
                v: a.v,
                go: { proy: a.name, mes },
                title: `${a.name}: ${uf((a.p || {}).deuda || 0)} → ${uf(a.r.deuda || 0)} (${sg(a.v, uf)})`,
              })),
              { fmt: (v) => sg(v, uf) },
            )
          : `<p class="note">${refD ? 'La deuda no cambió en ningún proyecto.' : ''}</p>`),
    )

    // 5) avance físico vs financiero (líneas por proyecto en obra)
    const obra = proy ? [proy] : F.uniq(rows.filter((r) => r.mes === mes && enObra(r)).map((r) => r.proy))
    const avChart = (p, small) => {
      const rs = serie.map((m) => all.find((r) => r.mes === m && r.proy === p))
      const last = rs[rs.length - 1] || {}
      return `<div class="bi-sm"><div class="bi-smh"><b>${esc(p)}</b><small>${esc(last.estado || '')} · financiero − físico: ${dpp((last.avFin ?? 0) - (last.avFis ?? 0)).replace('=', 'sin brecha')}</small></div>${Charts.lines({
        labels: serie.map(mesAx),
        series: [
          { name: 'Avance físico', color: C.a, values: rs.map((r) => (r ? r.avFis : null)) },
          { name: 'Avance financiero', color: C.b, values: rs.map((r) => (r ? r.avFin : null)) },
        ],
        min: 0,
        max: 1,
        fmt: pct,
        axisFmt: pctAx,
        height: small ? 200 : 240,
        width: small ? 460 : 720,
        label: 'Avance físico vs financiero · ' + p,
      })}</div>`
    }
    const g5 = U.card(
      {
        title: 'Avance físico vs avance financiero de obra',
        sub: proy ? 'Evolución al cierre de cada mes' : `Proyectos en obra al cierre de ${F.mesLargo(mes)} · un financiero sobre el físico indica pagos adelantados al avance`,
      },
      obra.length
        ? `<div class="bi-grid${obra.length > 1 ? '' : ' one'}">${obra.map((p) => avChart(p, obra.length > 1)).join('')}</div>` +
            Charts.legend([{ name: 'Avance físico', color: C.a, line: true }, { name: 'Avance financiero', color: C.b, line: true }])
        : '<p class="note">No hay proyectos en obra en este cierre.</p>',
    )

    // 6) avance de ventas y recaudación por proyecto (cierre seleccionado)
    const pr = [...A.values()].filter((r) => (r.unid || 0) > 0 || (r.venUn || 0) > 0)
    const meter = (r) => {
      const esU = r.escUn || 0
      const prU = r.promUn || 0
      const diU = r.dispUn || 0
      const tot = esU + prU + diU
      const ing = (r.recaud || 0) + (r.porRec || 0)
      const t1 = `${r.proy}: escrituradas ${F.int(esU)} · promesadas ${F.int(prU)} · disponibles ${F.int(diU)} un.`
      return U.goRow(
        { proy: r.proy, mes },
        `<td>${esc(r.proy)}<small>${esc(r.estado || '')}</small></td>
        <td><div class="bi-seg" role="img" aria-label="${esc(t1)}" title="${esc(t1)}">${tot ? [
          [esU, C.a],
          [prU, C.b],
          [diU, C.ctx],
        ]
          .filter(([v]) => v > 0)
          .map(([v, c]) => `<i style="flex:${v} 1 0;background:${c}"></i>`)
          .join('') : ''}</div></td>
        <td class="n">${tot ? F.pct(esU + prU, tot) : '–'}</td>
        <td><div class="bi-seg thin" title="${esc(`Recaudado ${uf(r.recaud || 0)} de ${uf(ing)}`)}">${ing ? `<i style="flex:${r.recaud || 0} 1 0;background:${C.a}"></i><i style="flex:${r.porRec || 0} 1 0;background:${C.ctx}"></i>` : ''}</div></td>
        <td class="n">${ing ? F.pct(r.recaud || 0, ing) : '–'}</td>`,
        { title: 'Ver el proyecto en la base' },
      )
    }
    const g6 = U.card(
      { title: 'Avance de ventas y recaudación por proyecto', sub: `Cierre ${F.mesLargo(mes)} · clic para ver el proyecto en la base` },
      `<div class="scroll"><table class="bi-mt" style="min-width:720px"><thead><tr><th>Proyecto</th><th style="width:34%">Unidades</th><th class="n">Vendido</th><th style="width:22%">Ingresos</th><th class="n">Recaudado</th></tr></thead><tbody>${pr
        .map(meter)
        .join('')}</tbody></table></div>` +
        Charts.legend([
          { name: 'Escrituradas / recaudado', color: C.a },
          { name: 'Promesadas', color: C.b },
          { name: 'Disponibles / por recuperar', color: C.ctx },
        ]),
    )

    // 7) cuadro comparativo por proyecto
    const d = (a, b, f) => (P && Math.abs(a - b) >= 0.5 ? `<small class="${a - b < 0 ? 'ng' : ''}">${sg(a - b, f)}</small>` : '')
    const cmpRow = (r) => {
      const p = Bm.get(r.proy) || {}
      const z = (k) => r[k] || 0
      const y = (k) => p[k] || 0
      return U.goRow(
        { proy: r.proy, mes },
        `<td>${esc(r.proy)}<small>${esc(r.inm || '')}</small></td><td>${esc(r.estado || '')}</td>
        <td class="n">${F.int(z('venUn'))}${d(z('venUn'), y('venUn'), F.int)}</td>
        <td class="n">${F.int(z('escUn'))}${d(z('escUn'), y('escUn'), F.int)}</td>
        <td class="n">${F.int(z('promUn'))}${d(z('promUn'), y('promUn'), F.int)}</td>
        <td class="n">${F.int(z('dispUn'))}${d(z('dispUn'), y('dispUn'), F.int)}</td>
        <td class="n">${F.int(z('venUF'))}${d(z('venUF'), y('venUF'), F.int)}</td>
        <td class="n">${F.int(z('recaud'))}${d(z('recaud'), y('recaud'), F.int)}</td>
        <td class="n">${F.int(z('deuda'))}${d(z('deuda'), y('deuda'), F.int)}</td>
        <td class="n">${pct(r.avFis)}${P && Math.abs((r.avFis ?? 0) - (p.avFis ?? 0)) >= 0.0005 ? `<small>${dpp((r.avFis ?? 0) - (p.avFis ?? 0))}</small>` : ''}</td>
        <td class="n">${pct(r.avFin)}${P && Math.abs((r.avFin ?? 0) - (p.avFin ?? 0)) >= 0.0005 ? `<small>${dpp((r.avFin ?? 0) - (p.avFin ?? 0))}</small>` : ''}</td>`,
        { title: 'Ver el proyecto en la base' },
      )
    }
    const tRow = `<tr><td colspan="2">Total</td>${['venUn', 'escUn', 'promUn', 'dispUn', 'venUF', 'recaud', 'deuda']
      .map((k) => `<td class="n">${F.int(T[k])}${P ? d(T[k], P[k], F.int) : ''}</td>`)
      .join('')}<td></td><td></td></tr>`
    const tabla = U.card(
      { title: 'Cuadro comparativo por proyecto', sub: cmp ? `${F.mesLargo(mes)} y variación contra ${F.mesLargo(cmp)} · montos en UF` : F.mesLargo(mes) + ' · montos en UF' },
      `<div class="tbox"><table class="bi-tb" style="min-width:1250px"><thead><tr><th>Proyecto</th><th>Estado</th><th class="n">Ventas Un.</th><th class="n">Escrituradas Un.</th><th class="n">Promesadas Un.</th><th class="n">Disponible Un.</th><th class="n">Ventas UF</th><th class="n">Recaudado UF</th><th class="n">Deuda UF</th><th class="n">Av. físico</th><th class="n">Av. financiero</th></tr></thead><tbody>${[
        ...A.values(),
      ]
        .map(cmpRow)
        .join('')}</tbody><tfoot>${tRow}</tfoot></table></div>`,
    )

    return `<div class="wrap">
      ${filtros}
      ${kpis}
      <div class="two">${g1}${g2}</div>
      <div class="two">${g3}${g4}</div>
      ${g5}
      ${g6}
      ${tabla}
    </div>`
  }

  // ---------- base de datos: igual que el Excel (más el mes de cierre) ----------
  const fmtCell = { uf: (v) => (v == null ? '' : F.int(v)), int: (v) => (v == null ? '' : F.int(v)), pct: (v) => (v == null ? '' : pct(v)), dec: (v) => (v == null ? '' : F.dec2(v)), date: (v) => F.fecha(v), text: null }
  const baseCols = [
    { key: 'mes', label: 'Mes de cierre', cell: (r) => `<span class="pill">${esc(F.mesCorto(r.mes))}</span>` },
    ...FIELDS.slice(0, 8).map(([k, label, type]) => ({ key: k, label, wrap: k === 'proy' || k === 'inm' || k === 'dir', ...(fmtCell[type] ? { num: true, cell: (r) => fmtCell[type](r[k]) } : {}) })),
    // (columnas de socios: se insertan aquí según los datos cargados)
    ...FIELDS.slice(8).map(([k, label, type]) => ({ key: k, label, ...(type === 'text' ? {} : { num: type !== 'date', cell: (r) => fmtCell[type](r[k]), value: type === 'date' ? undefined : (r) => r[k] }) })),
  ]
  const SOC_AT = 9
  const columns = baseCols.slice()
  function syncSocios(socios) {
    const cols = socios.map((s) => ({ key: 'soc:' + s, label: 'Estructura Societaria · ' + s, num: true, value: (r) => (r.soc && r.soc[s] != null ? r.soc[s] : null), cell: (r) => (r.soc && r.soc[s] ? pct(r.soc[s]) : '') }))
    columns.splice(0, columns.length, ...baseCols.slice(0, SOC_AT), ...cols, ...baseCols.slice(SOC_AT))
  }

  MDA.registerModule({
    id: 'balance',
    label: 'Balance Inmobiliario',
    section: 'CONTROL DE GESTIÓN',
    hint: 'Sube uno o varios cierres mensuales del Balance Inmobiliario (AAAA_MM_Balance_Inmobiliario_MDA_Bancos.xlsx). El mes se toma del nombre del archivo; un mes que ya existe se reemplaza.',
    upload: 'history',
    parse(wb, fileName) {
      const p = parse(wb, fileName)
      // marca de archivo para que, si llegan dos del mismo mes, gane el último
      const tag = fileName + '#' + Math.random()
      p.rows.forEach((r) => Object.defineProperty(r, '__f', { value: tag, enumerable: false }))
      return p
    },
    merge,
    calc: { periodos, periodo, addM, mesDesdeNombre, headers, parse, merge, totalMes, flujo, enObra, mesesDe, FIELDS },
    extraMeta(rows) {
      const meses = mesesDe(rows)
      const socios = []
      for (const r of rows.slice().reverse()) for (const s of Object.keys(r.soc || {})) if (!socios.includes(s)) socios.push(s)
      return { meses, socios }
    },
    stamp(meta) {
      const ms = (meta.extra && meta.extra.meses) || []
      const a = ms[0]
      const b = ms[ms.length - 1]
      return {
        ok: ms.length > 0,
        html: `Último cierre: <b>${F.mesLargo(b)}</b> · histórico ${F.mesCorto(a)} a ${F.mesCorto(b)} (${ms.length} ${ms.length === 1 ? 'cierre' : 'cierres'}) · cargada ${F.fechaHora(meta.cargado)}`,
      }
    },
    report: { init: () => ({ per: 'u12', d1: '', d2: '', emp: '', est: '', proy: '', unit: 'uf' }), render },
    base: {
      prep(rows, meta) {
        syncSocios((meta.extra && meta.extra.socios) || F.uniq(rows.flatMap((r) => Object.keys(r.soc || {}))))
        return rows
      },
      filters: [
        { type: 'select', name: 'mes', label: 'Mes de cierre', flex: '0 1 190px', options: (rows) => mesesDe(rows).reverse().map((m) => [m, F.mesLargo(m)]) },
        { type: 'select', name: 'proy', label: 'Proyecto', flex: '1 1 240px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.proy))) },
        { type: 'select', name: 'estado', label: 'Estado', flex: '0 1 200px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.estado))) },
        { type: 'select', name: 'banco', label: 'Banco', flex: '0 1 170px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.banco))) },
        { type: 'text', name: 'inm', label: 'Inmobiliaria o RUT', flex: '1 1 200px', placeholder: 'Nombre o RUT' },
      ],
      match: (r, f) =>
        (!f.mes || r.mes === f.mes) &&
        (!f.proy || r.proy === f.proy) &&
        (!f.estado || r.estado === f.estado) &&
        (!f.banco || r.banco === f.banco) &&
        (!f.inm || F.contains(r.inm, f.inm) || F.rutContains(r.rut, f.inm)),
      count: (rows) => {
        const nm = F.uniq(rows.map((r) => r.mes)).length
        return `${F.int(rows.length)} ${rows.length === 1 ? 'fila' : 'filas'} · ${F.int(nm)} ${nm === 1 ? 'cierre' : 'cierres'} · ventas UF ${F.int(rows.reduce((s, r) => s + (r.venUF || 0), 0))}`
      },
      minWidth: 4200,
      defaultSort: { key: 'mes', dir: -1 },
      columns,
    },
  })
})((window.MDA = window.MDA || {}))
