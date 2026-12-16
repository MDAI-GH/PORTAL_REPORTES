/*
 * Informe de Ventas (Control de Gestión): informe diario de ventas por proyecto.
 * Se toma la hoja «Resumen» del Excel diario (con los valores ya calculados por sus fórmulas):
 * totales del mes y del día, viviendas / no viviendas, tipos de unidad, detalle de viviendas por
 * proyecto y la serie diaria del gráfico «Avance de Ventas». No tiene base de datos: cada archivo
 * reemplaza al anterior.
 */
;(function (MDA) {
  const { U, F, X, Charts } = MDA
  const { esc } = U

  // columnas de la hoja Resumen (en el orden del Excel)
  const COLS = [
    ['ini', 'STOCK INIC.'],
    ['ven', 'VENDIDAS'],
    ['prom', 'PROMESAS'],
    ['cie', 'CIERRES'],
    ['res', 'RESERVAS'],
    ['pre', 'PRE RESERVAS'],
    ['des', 'DESISTIDAS'],
    ['fin', 'STOCK FIN.'],
  ]
  const KEYS = COLS.map((c) => c[0])
  const LBL = Object.fromEntries(COLS)
  const norm = (s) => X.looseHeader(s)

  const isDate = (v) => (typeof v === 'number' && v > 30000 && v < 80000) || v instanceof Date
  const val = (v) => (X.hasValue(v) ? X.num(v) : null)

  /** Fecha del archivo «AA.MM.DD_Informe_Ventas» (respaldo si la hoja no trae la fecha). */
  function fechaDesdeNombre(name) {
    const m = String(name || '').match(/(?:^|\D)(\d{2})\.(\d{2})\.(\d{2})(?!\d)/)
    if (!m) return ''
    const iso = '20' + m[1] + '-' + m[2] + '-' + m[3]
    return /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(iso) ? iso : ''
  }

  function parse(wb, fileName) {
    const names = wb.SheetNames
    const sheet = names.find((n) => norm(n) === 'RESUMEN') || names.find((n) => /^resumen$/i.test(n.trim()))
    if (!sheet) throw new Error('No se encontró la hoja «Resumen». Sube el Excel del Informe de Ventas (hojas Resumen, Detalle, Reporte…).')
    const g = X.sheetGrid(wb, sheet)

    // fila de encabezados: la primera con «STOCK INIC.» y «VENDIDAS»
    let hr = -1
    let col = {}
    for (let i = 0; i < Math.min(g.length, 40) && hr < 0; i++) {
      const row = g[i] || []
      const m = {}
      row.forEach((c, j) => {
        const k = COLS.find(([, l]) => norm(c) === norm(l))
        if (k && m[k[0]] == null) m[k[0]] = j
      })
      if (m.ini != null && m.ven != null) {
        hr = i
        col = m
      }
    }
    if (hr < 0) throw new Error('La hoja «Resumen» no tiene los encabezados STOCK INIC. / VENDIDAS / PROMESAS…')
    const faltan = COLS.filter(([k]) => col[k] == null).map(([, l]) => l)
    if (faltan.length) throw new Error('Faltan columnas en la hoja «Resumen»: ' + faltan.join(', '))
    const c0 = Math.min(...Object.values(col))
    const cMax = Math.max(...Object.values(col))

    // fecha del informe: la celda de fecha sobre los encabezados (en el Excel, =HOY()-1)
    let fecha = ''
    for (let i = 0; i < hr && !fecha; i++) for (const c of g[i] || []) if (!fecha && isDate(c)) fecha = X.toIso(c)
    if (!fecha) fecha = fechaDesdeNombre(fileName)

    const label = (row) => {
      for (let j = c0 - 1; j >= 0; j--) if (X.txt(row[j])) return X.txt(row[j])
      return ''
    }
    const rows = []
    let sec = 'tipo'
    let fechaRow = -1
    for (let i = hr + 1; i < g.length; i++) {
      const row = g[i] || []
      const lb = label(row)
      const L = norm(lb)
      if (!lb) continue
      if (L === 'FECHA') {
        fechaRow = i
        break
      }
      // encabezado repetido (DETALLE VIVIENDAS | STOCK INIC. | …)
      if (norm(row[col.ini]) === norm(LBL.ini)) {
        sec = 'proy'
        continue
      }
      const r = { t: sec, nombre: lb }
      if (L === 'TOTALMES') r.t = 'mes'
      else if (L === 'TOTALDIA') r.t = 'dia'
      else if (L === 'VIVIENDAS' || L === 'NOVIVIENDAS') r.t = 'viv'
      else if (L.startsWith('TOTALVIVIENDAS')) r.t = 'totviv'
      for (const k of KEYS) r[k] = val(row[col[k]])
      const nota = row
        .slice(cMax + 1)
        .map(X.txt)
        .filter((s) => s && !/^-?[\d.,]+$/.test(s))
        .join(' ')
      if (nota) r.nota = nota
      rows.push(r)
    }
    if (!rows.some((r) => r.t === 'mes')) throw new Error('La hoja «Resumen» no tiene la fila «TOTAL MES».')

    // serie diaria del gráfico «Avance de Ventas»: fila FECHA y las series bajo ella
    const dias = []
    if (fechaRow >= 0) {
      const fr = g[fechaRow]
      const series = []
      for (let i = fechaRow + 1; i < g.length; i++) {
        const row = g[i] || []
        const lb = label(row)
        if (!lb) break
        series.push([lb, row])
      }
      fr.forEach((c, j) => {
        if (j < c0 || !isDate(c)) return
        const d = X.toIso(c)
        if (fecha && d > fecha) return // días futuros del mes (en el Excel repiten el total del mes)
        const v = {}
        for (const [lb, row] of series) v[lb] = val(row[j])
        dias.push({ t: 'serie', fecha: d, v })
      })
    }
    rows.push(...dias)
    const M = rows.find((r) => r.t === 'mes')
    return {
      rows,
      corteSugerido: fecha,
      resumen: `Informe al ${F.fecha(fecha) || '(sin fecha)'} · vendidas ${F.int(M.ven)} de ${F.int(M.ini)} · stock final ${F.int(M.fin)} · ${dias.length} días en el gráfico`,
    }
  }

  // ---------- informe ----------
  const C = { a: 'var(--bi-a, #4f7bc7)', b: 'var(--bi-b, #0f8a6c)', neg: 'var(--bi-neg, #c2410c)', ctx: 'var(--bi-ctx, #dbe3ef)' }
  const SERIE_COLOR = [C.a, C.b, C.neg]
  const n = (v) => (v == null ? '–' : F.int(v))
  const z = (v) => v || 0

  function tabla(title, sub, rows, { total, foot, label = '' } = {}) {
    const th = `<tr><th>${esc(label)}</th>${COLS.map(([, l]) => `<th class="n">${esc(l)}</th>`).join('')}</tr>`
    const tr = (r, cls = '') => `<tr class="${cls}"><td>${esc(r.nombre)}${r.nota ? `<small>${esc(r.nota)}</small>` : ''}</td>${KEYS.map((k) => `<td class="n${k === 'fin' ? ' vt-fin' : ''}">${n(r[k])}</td>`).join('')}</tr>`
    return U.card(
      { title, sub },
      `<div class="tbox"><table class="bi-tb vt-tb" style="min-width:860px"><thead>${th}</thead><tbody>${rows.map((r) => tr(r, r.t === 'mes' ? 'vt-strong' : '')).join('') || U.emptyRow(9)}</tbody>${
        total ? `<tfoot>${tr(total)}</tfoot>` : ''
      }</table></div>${foot || ''}`,
    )
  }

  function render(data) {
    const all = data.rows
    const fecha = data.meta.extra?.fecha || data.meta.corte
    const M = all.find((r) => r.t === 'mes') || {}
    const D = all.find((r) => r.t === 'dia') || {}
    const viv = all.filter((r) => r.t === 'viv')
    const tipos = all.filter((r) => r.t === 'tipo')
    const proys = all.filter((r) => r.t === 'proy')
    const totViv = all.find((r) => r.t === 'totviv')
    const dias = all.filter((r) => r.t === 'serie').sort((a, b) => a.fecha.localeCompare(b.fecha))
    const mes = fecha ? F.mesLargo(fecha.slice(0, 7)) : ''
    const hoy = (k) => (D[k] ? ` · <b>+${F.int(D[k])}</b> el día` : ' · sin movimiento el día')

    const head = `<p class="bi-per">Informe al <b>${F.fecha(fecha)}</b> · acumulado de <b>${esc(mes)}</b> y movimiento del día · cargado ${F.fechaHora(data.meta.cargado)}</p>`
    const kpis = U.kpis(
      [
        U.kpi('Vendidas', F.int(M.ven), `de ${F.int(M.ini)} un. de stock inicial · ${F.pct(z(M.ven), z(M.ini))}`),
        U.kpi('Stock final', F.int(M.fin) + ' un.', `${F.pct(z(M.fin), z(M.ini))} del stock inicial`),
        U.kpi('Promesas del mes', F.int(M.prom), hoy('prom').slice(3)),
        U.kpi('Cierres del mes', F.int(M.cie), hoy('cie').slice(3)),
        U.kpi('Reservas · Pre reservas', F.int(M.res) + ' · ' + F.int(M.pre), `Día: ${F.int(D.res)} reservas · ${F.int(D.pre)} pre reservas`),
        U.kpi('Desistidas del mes', F.int(M.des), hoy('des').slice(3), z(M.des) > 0 ? 'warn' : undefined),
      ],
      true,
    )

    // 1) gráfico del Excel: Avance de Ventas (acumulado del mes, día a día)
    const sNames = F.uniq(dias.flatMap((d) => Object.keys(d.v || {})))
    const ordered = ['Promesas', 'Cierres', 'Desistidas'].filter((s) => sNames.includes(s)).concat(sNames.filter((s) => !['Promesas', 'Cierres', 'Desistidas'].includes(s)))
    const series = ordered.map((s, i) => ({ name: s, color: SERIE_COLOR[i] || C.ctx, values: dias.map((d) => (d.v[s] == null ? null : d.v[s])) }))
    const maxV = Math.max(1, ...series.flatMap((s) => s.values.filter((v) => v != null)))
    const avance = U.card(
      { title: 'Avance de Ventas', sub: `Acumulado del mes al cierre de cada día · ${esc(mes)}` },
      dias.length
        ? Charts.lines({
            labels: dias.map((d) => d.fecha.slice(8, 10) + '-' + F.MES[+d.fecha.slice(5, 7) - 1]),
            series,
            min: 0,
            max: maxV < 4 ? 4 : undefined,
            fmt: (v) => F.int(v) + ' un.',
            axisFmt: (v) => F.int(v),
            height: 260,
            label: 'Avance de Ventas',
          }) + Charts.legend(series.map((s) => ({ name: s.name, color: s.color, line: true })))
        : '<p class="note">El archivo no trae la serie diaria (fila FECHA de la hoja Resumen).</p>',
    )

    // 2) avance de ventas por proyecto (viviendas): vendidas y stock
    const pmax = Math.max(1, ...proys.map((p) => z(p.ini)))
    const porProy = U.card(
      { title: 'Avance de ventas por proyecto', sub: 'Viviendas · largo de la barra = stock inicial del proyecto' },
      proys.length
        ? `<div class="vt-fun vt-proy">${proys
            .map((p) => {
              const ven = z(p.ven)
              const fin = Math.max(0, z(p.fin))
              const t = `${p.nombre}: vendidas ${F.int(ven)} de ${F.int(p.ini)} · stock ${F.int(fin)} un.`
              return `<div class="vt-frow" title="${esc(t)}"><span>${esc(p.nombre)}</span><div class="vt-fbar"><div class="bi-seg" role="img" aria-label="${esc(t)}" style="width:${(z(p.ini) / pmax) * 100}%">${
                ven ? `<i style="flex:${ven} 1 0;background:${C.a}"></i>` : ''
              }${fin ? `<i style="flex:${fin} 1 0;background:${C.ctx}"></i>` : ''}</div></div><b>${F.pct(ven, z(p.ini))}</b><small>stock ${F.int(fin)}</small></div>`
            })
            .join('')}</div>` +
            Charts.legend([
              { name: 'Vendidas', color: C.a },
              { name: 'Stock disponible', color: C.ctx },
            ])
        : '<p class="note">Sin detalle de viviendas por proyecto.</p>',
    )

    // 3) gestión comercial del mes: pre reservas → reservas → promesas → cierres, y desistidas
    const etapas = [
      ['pre', 'Pre reservas', C.a],
      ['res', 'Reservas', C.a],
      ['prom', 'Promesas', C.a],
      ['cie', 'Cierres', C.b],
      ['des', 'Desistidas', C.neg],
    ]
    const emax = Math.max(1, ...etapas.map(([k]) => z(M[k])))
    const embudo = U.card(
      { title: 'Gestión comercial del mes', sub: 'Unidades acumuladas en el mes (todas las tipologías) y movimiento del día' },
      `<div class="vt-fun">${etapas
        .map(([k, l, c]) => {
          const v = z(M[k])
          const d = z(D[k])
          return `<div class="vt-frow" title="${esc(`${l}: ${F.int(v)} en el mes · ${F.int(d)} el día`)}"><span>${esc(l)}</span><div class="vt-fbar"><i style="width:${v ? Math.max(1.5, (v / emax) * 100) : 0}%;background:${c}"></i></div><b>${F.int(v)}</b><small>${d ? '+' + F.int(d) + ' día' : ''}</small></div>`
        })
        .join('')}</div>`,
    )

    // 4) stock final por tipo de unidad
    const tmax = Math.max(1, ...tipos.map((t) => z(t.ini)))
    const conStock = tipos.filter((t) => z(t.ini) > 0)
    const porTipo = U.card(
      { title: 'Stock por tipo de unidad', sub: 'Vendidas y stock final sobre el stock inicial de cada tipo' },
      conStock.length
        ? `<div class="vt-fun">${conStock
            .map((t) => {
              const ven = z(t.ven)
              const fin = Math.max(0, z(t.fin))
              const tt = `${t.nombre}: vendidas ${F.int(ven)} · stock ${F.int(fin)} de ${F.int(t.ini)}`
              return `<div class="vt-frow" title="${esc(tt)}"><span>${esc(t.nombre)}</span><div class="vt-fbar"><div class="bi-seg" style="width:${(z(t.ini) / tmax) * 100}%">${ven ? `<i style="flex:${ven} 1 0;background:${C.a}"></i>` : ''}${
                fin ? `<i style="flex:${fin} 1 0;background:${C.ctx}"></i>` : ''
              }</div></div><b>${F.int(fin)}</b><small>de ${F.int(t.ini)}</small></div>`
            })
            .join('')}</div>` +
            Charts.legend([
              { name: 'Vendidas', color: C.a },
              { name: 'Stock final', color: C.ctx },
            ])
        : '<p class="note">Sin unidades por tipo.</p>',
    )

    const tTot = tabla('Resumen del mes', `Acumulado de ${esc(mes)} y movimiento del día ${F.fecha(fecha)}`, [M, D].filter((r) => r.nombre).concat(viv), { label: '' })
    const tTipo = tabla('Por tipo de unidad', 'Todas las unidades de los proyectos vigentes', tipos, { label: 'Tipo de unidad' })
    const tProy = tabla('Detalle viviendas', 'Viviendas por proyecto', proys, { total: totViv, label: 'Proyecto' })

    return `<div class="wrap">
      ${head}
      ${kpis}
      ${tTot}
      <div class="two">${avance}${embudo}</div>
      <div class="two">${porProy}${porTipo}</div>
      ${tTipo}
      ${tProy}
    </div>`
  }

  MDA.registerModule({
    id: 'ventas',
    label: 'Informe de Ventas',
    section: 'CONTROL DE GESTIÓN',
    hint: 'Sube el Excel diario del Informe de Ventas (AA.MM.DD_Informe_Ventas.xlsm). Se lee la hoja «Resumen»; cada archivo reemplaza al anterior.',
    upload: 'single',
    corteDelArchivo: true,
    parse,
    extraMeta: (rows, parsed) => ({ fecha: parsed[0] && parsed[0].corteSugerido }),
    stamp(meta) {
      const f = (meta.extra && meta.extra.fecha) || meta.corte
      return { ok: true, html: `Informe al <b>${F.fecha(f)}</b> · cargado ${F.fechaHora(meta.cargado)}` }
    },
    report: { init: () => ({}), render },
  })

  MDA.ventas = { parse, fechaDesdeNombre }
})((window.MDA = window.MDA || {}))
