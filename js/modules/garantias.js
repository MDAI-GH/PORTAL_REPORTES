/*
 * Garantías (Finanzas): pólizas y boletas de garantía de los proyectos.
 * Hoja «POLIZAS» del Informe de Garantías: la tabla VIGENTES guarda el histórico (cada endoso o
 * renovación agrega una línea con el mismo número, y solo la última queda con ESTATUS «Vigente»),
 * y la tabla EN GESTION las garantías en trámite. La base conserva todas las líneas, numeradas
 * como endosos de su garantía; el informe muestra lo vigente.
 */
;(function (MDA) {
  const { U, F, X, Charts } = MDA
  const { esc } = U

  // columnas de la tabla VIGENTES, en el orden del Excel: [clave, encabezado, tipo]
  const FIELDS = [
    ['inm', 'INMOBILIARIA', 'text'],
    ['proy', 'PROYECTO', 'text'],
    ['gar', 'GARANTIA', 'text'],
    ['doc', 'DOCUMENTO', 'text'],
    ['emp', 'EMPRESA', 'text'],
    ['num', 'NUMERO', 'text'],
    ['aseg', 'ASEGURADO', 'text'],
    ['monto', 'MONTO UF', 'num'],
    ['costo', 'COSTO', 'num'],
    ['ini', 'INICIO', 'date'],
    ['vcto', 'VCTO', 'date'],
    ['tasa', 'TASA', 'num'],
    ['dias', 'DIAS', 'num'],
    ['estatus', 'ESTATUS', 'text'],
    ['obs', 'OBS.', 'text'],
    ['respaldo', 'DOC', 'text'],
  ]
  // EN GESTION: [clave, encabezado]
  const GEST = [
    ['inm', 'INMOBILIARIA'],
    ['proy', 'PROYECTO'],
    ['gar', 'OBJETIVO'],
    ['doc', 'DOCUMENTO'],
    ['aseg', 'ASEGURADO'],
    ['monto', 'MONTO UF'],
    ['ini', 'INICIO'],
    ['vcto', 'VCTO'],
    ['tasa', 'TASA'],
    ['anios', 'AÑOS'],
    ['costo', 'COSTO'],
    ['pesos', '$'],
  ]
  const H = (s) => X.looseHeader(s)
  const titulo = (s) => X.txt(s).toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())

  /** Busca una fila con todos los encabezados y devuelve {fila, columnas}. */
  function header(g, names, from = 0) {
    for (let i = from; i < g.length; i++) {
      const row = g[i] || []
      const idx = {}
      row.forEach((c, j) => {
        const h = H(c)
        const k = names.find(([, n]) => H(n) === h)
        if (k && idx[k[0]] == null) idx[k[0]] = j
      })
      if (names.every(([k]) => idx[k] != null)) return { i, idx }
    }
    return null
  }

  const OPC_VIG = new Set(['obs', 'respaldo', 'tasa', 'dias', 'costo'])
  function parse(wb) {
    let sheet = wb.SheetNames.find((n) => /poliza/i.test(n.normalize('NFD').replace(/[̀-ͯ]/g, ''))) || wb.SheetNames[0]
    let g = X.sheetGrid(wb, sheet)
    let hv = header(
      g,
      FIELDS.filter(([k]) => !OPC_VIG.has(k)),
    )
    if (!hv)
      for (const n of wb.SheetNames) {
        const gg = X.sheetGrid(wb, n)
        const h = header(gg, FIELDS.filter(([k]) => !OPC_VIG.has(k)))
        if (h) {
          g = gg
          hv = h
          sheet = n
          break
        }
      }
    if (!hv) throw new Error('No se encontró la tabla de garantías (encabezados INMOBILIARIA, PROYECTO, GARANTIA, DOCUMENTO, EMPRESA, NUMERO, ASEGURADO, MONTO UF, INICIO, VCTO, ESTATUS).')
    // n° de fila del Excel (la grilla parte en la primera fila usada de la hoja)
    const ref = wb.Sheets[sheet] && wb.Sheets[sheet]['!ref']
    const off = ref ? XLSX.utils.decode_range(ref).s.r : 0
    // columnas opcionales: buscarlas en la misma fila (la de días viene en minúscula: «dias»)
    const hrow = g[hv.i]
    for (const [k, n] of FIELDS) if (hv.idx[k] == null) hv.idx[k] = hrow.findIndex((c) => H(c) === H(n))

    const cell = (row, k, type) => {
      const j = hv.idx[k]
      const v = j >= 0 ? row[j] : null
      if (type === 'num') return X.hasValue(v) ? X.num(v) : null
      if (type === 'date') return X.toIso(v) || ''
      return X.txt(v)
    }
    const rows = []
    let i = hv.i + 1
    for (; i < g.length; i++) {
      const row = g[i] || []
      const inm = cell(row, 'inm')
      const num = cell(row, 'num')
      if (!inm && !num) break // fin de la tabla (la fila siguiente trae solo el total)
      const r = { t: 'pol', fila: i + 1 + off }
      for (const [k, , type] of FIELDS) r[k] = cell(row, k, type)
      r.vig = /^vigente$/i.test(r.estatus)
      rows.push(r)
    }
    if (!rows.length) throw new Error('La tabla de garantías no tiene filas.')

    // EN GESTION (opcional): después de la tabla principal
    const hg = header(g, GEST.filter(([k]) => ['inm', 'proy', 'gar', 'monto'].includes(k)), i)
    if (hg) {
      for (const [k, n] of GEST) if (hg.idx[k] == null) hg.idx[k] = g[hg.i].findIndex((c) => H(c) === H(n))
      for (let j = hg.i + 1; j < g.length; j++) {
        const row = g[j] || []
        const v = (k) => (hg.idx[k] >= 0 ? row[hg.idx[k]] : null)
        if (!X.txt(v('inm')) && !X.txt(v('proy'))) break
        rows.push({
          t: 'gest',
          fila: j + 1 + off,
          inm: X.txt(v('inm')),
          proy: X.txt(v('proy')),
          gar: X.txt(v('gar')),
          doc: X.txt(v('doc')),
          aseg: X.txt(v('aseg')),
          monto: X.hasValue(v('monto')) ? X.num(v('monto')) : null,
          ini: X.toIso(v('ini')) || '',
          vcto: X.toIso(v('vcto')) || '',
          tasa: X.hasValue(v('tasa')) ? X.num(v('tasa')) : null,
          anios: X.hasValue(v('anios')) ? X.num(v('anios')) : null,
          costo: X.hasValue(v('costo')) ? X.num(v('costo')) : null,
          pesos: X.hasValue(v('pesos')) ? X.num(v('pesos')) : null,
        })
      }
    }
    historial(rows)
    const pol = rows.filter((r) => r.t === 'pol')
    const vig = pol.filter((r) => r.vig)
    const gest = rows.filter((r) => r.t === 'gest')
    return {
      rows,
      resumen: `${F.int(pol.length)} líneas de historial · ${F.int(new Set(pol.map((r) => r.gid)).size)} garantías · ${vig.length} vigentes por UF ${F.int(vig.reduce((s, r) => s + (r.monto || 0), 0))}${
        gest.length ? ` · ${gest.length} en gestión` : ''
      }`,
    }
  }

  /**
   * Agrupa las líneas de una misma garantía (mismo número; si el número es genérico, como «VARIOS»,
   * además el proyecto y el tipo) y las numera como endosos en el orden del Excel.
   * También unifica la escritura del proyecto (Puerto Horizonte Ii / II → una sola).
   */
  function historial(rows) {
    const pol = rows.filter((r) => r.t === 'pol')
    const canon = new Map()
    for (const r of pol.filter((x) => x.vig).concat(pol)) {
      const k = F.fold(r.proy)
      if (!canon.has(k)) canon.set(k, r.proy)
    }
    for (const r of rows) if (r.proy) r.proy = canon.get(F.fold(r.proy)) || r.proy
    const groups = new Map()
    for (const r of pol) {
      const n = String(r.num || '').replace(/\s+/g, '').toUpperCase()
      const generic = !n || /^(VARIOS|S\/N|SN|-)$/.test(n)
      const gid = (generic ? F.fold(r.proy) + '|' + F.fold(r.gar) + '|' : '') + F.fold(r.emp) + '|' + n
      r.gid = gid
      if (!groups.has(gid)) groups.set(gid, [])
      groups.get(gid).push(r)
    }
    for (const list of groups.values())
      list.forEach((r, i) => {
        r.endoso = i + 1
        r.endosos = list.length
      })
    return groups
  }

  // ---------- informe ----------
  const TIPO_COL = ['var(--bi-a, #4f7bc7)', 'var(--bi-b, #0f8a6c)', 'var(--ap-reclas, #e39b4f)', 'var(--bi-neg, #c2410c)']
  const CTX = 'var(--bi-ctx, #dbe3ef)'
  const uf = (v) => 'UF ' + F.int(v)
  const ufAx = (v) => (Math.abs(v) >= 1e3 ? F.int(v / 1e3) + ' mil' : F.int(v))
  const sum = (a, k = 'monto') => a.reduce((s, r) => s + (r[k] || 0), 0)
  const diasA = (iso, hoy) => (iso && hoy ? F.dayNumber(iso) - F.dayNumber(hoy) : null)
  const tasaTxt = (v) => (v == null ? '' : (v * 100).toLocaleString('es-CL', { maximumFractionDigits: 2 }) + ' %')

  /** Barras horizontales (una escala): items = [{name, segs:[{v,color,title}], val, sub, go}] */
  function barras(items, { fmt = uf } = {}) {
    const max = Math.max(1, ...items.map((it) => it.segs.reduce((s, x) => s + Math.max(0, x.v), 0)))
    return `<div class="vt-fun gr-fun">${items
      .map((it) => {
        const tot = it.segs.reduce((s, x) => s + Math.max(0, x.v), 0)
        const segs = it.segs
          .filter((s) => s.v > 0)
          .map((s) => `<i style="flex:${s.v} 1 0;background:${s.color}" title="${esc(s.title || '')}"></i>`)
          .join('')
        const tag = it.go ? 'button' : 'div'
        return `<${tag} class="vt-frow${it.go ? ' gr-go' : ''}"${it.go ? ` type="button" data-go="${U.json(it.go)}"` : ''} title="${esc(it.title || it.name + ': ' + fmt(tot))}"><span>${esc(it.name)}</span><div class="vt-fbar"><div class="bi-seg" style="width:${(tot / max) * 100}%">${segs}</div></div><b>${
          it.val != null ? it.val : fmt(tot)
        }</b><small>${it.sub || ''}</small></${tag}>`
      })
      .join('')}</div>`
  }

  function render(data, u) {
    const hoy = data.meta.corte || F.todayIso()
    const all = data.rows.filter((r) => r.t === 'pol')
    const vigAll = all.filter((r) => r.vig)
    const inms = F.uniq(vigAll.map((r) => r.inm))
    const tiposAll = F.uniq(vigAll.map((r) => r.gar))
    const emps = F.uniq(vigAll.map((r) => r.emp))
    const asegs = F.uniq(vigAll.map((r) => r.aseg))
    const pick = (v, list) => (list.includes(v) ? v : '')
    const f = { inm: pick(u.inm, inms), gar: pick(u.gar, tiposAll), emp: pick(u.emp, emps), aseg: pick(u.aseg, asegs) }
    const ok = (r) => (!f.inm || r.inm === f.inm) && (!f.gar || r.gar === f.gar) && (!f.emp || r.emp === f.emp) && (!f.aseg || r.aseg === f.aseg)
    const vig = vigAll.filter(ok).sort((a, b) => (a.vcto || '9').localeCompare(b.vcto || '9'))
    const gest = data.rows.filter((r) => r.t === 'gest' && (!f.inm || r.inm === f.inm) && (!f.gar || r.gar === f.gar))
    const byGid = U.memo(data, 'gr-gid', () => {
      const m = new Map()
      for (const r of all) {
        if (!m.has(r.gid)) m.set(r.gid, [])
        m.get(r.gid).push(r)
      }
      return m
    })
    // color por tipo de garantía (los de más monto primero, estable entre filtros)
    const tipos = [...tiposAll].sort((a, b) => sum(vigAll.filter((r) => r.gar === b)) - sum(vigAll.filter((r) => r.gar === a)))
    const colTipo = (t) => TIPO_COL[tipos.indexOf(t)] || CTX
    const segsTipo = (list) => tipos.map((t) => ({ v: sum(list.filter((r) => r.gar === t)), color: colTipo(t), title: t + ': ' + uf(sum(list.filter((r) => r.gar === t))) }))
    const legTipo = Charts.legend(tipos.filter((t) => vig.some((r) => r.gar === t)).map((t) => ({ name: titulo(t), color: colTipo(t) })))

    const filtros =
      U.bar([
        U.field('Inmobiliaria', U.select('inm', f.inm, U.opts(inms), { all: 'Todas' }), '1 1 200px'),
        U.field('Garantía', U.select('gar', f.gar, tiposAll.map((t) => [t, titulo(t)]), { all: 'Todas' }), '1 1 200px'),
        U.field('Emisor', U.select('emp', f.emp, U.opts(emps), { all: 'Todos' }), '1 1 170px'),
        U.field('Asegurado / beneficiario', U.select('aseg', f.aseg, U.opts(asegs), { all: 'Todos' }), '1 1 220px'),
      ]) + `<p class="bi-per">Garantías <b>vigentes</b> al <b>${F.fecha(hoy)}</b> (fecha de corte) · ${vig.length} de ${vigAll.length} · el historial completo de endosos está en la base de datos</p>`

    // ---- KPIs
    const total = sum(vig)
    const prox = vig.find((r) => r.vcto && r.vcto >= hoy)
    const vencidas = vig.filter((r) => r.vcto && r.vcto < hoy)
    const en180 = vig.filter((r) => r.vcto && r.vcto >= hoy && diasA(r.vcto, hoy) <= 180)
    const costo = sum(vig, 'costo')
    const tipoKpis = tipos.slice(0, 2).map((t) => {
      const l = vig.filter((r) => r.gar === t)
      return U.kpi(esc(titulo(t)) + ' (UF)', F.int(sum(l)), `${l.length} ${l.length === 1 ? 'garantía' : 'garantías'} · ${F.pct(sum(l), total)}`)
    })
    const kpis = U.kpis(
      [
        U.kpi('Monto vigente (UF)', F.int(total), `${vig.length} ${vig.length === 1 ? 'garantía vigente' : 'garantías vigentes'}`),
        ...tipoKpis,
        U.kpi('Próximo vencimiento', prox ? F.fecha(prox.vcto) : '–', prox ? `${esc(prox.proy)} · ${esc(titulo(prox.gar))} · en ${F.int(diasA(prox.vcto, hoy))} días` : 'sin vencimientos pendientes'),
        U.kpi(
          'Vencen en 180 días (UF)',
          F.int(sum(en180)),
          vencidas.length ? `<b>${vencidas.length} vigente${vencidas.length === 1 ? '' : 's'} con fecha vencida</b> · ${en180.length} por vencer` : `${en180.length} ${en180.length === 1 ? 'garantía' : 'garantías'}`,
          vencidas.length || en180.length ? 'warn' : undefined,
        ),
        U.kpi('Costo vigente (UF)', F.dec2(costo), `${F.pct(costo, total)} del monto · primas de las líneas vigentes`),
      ],
      true,
    )

    // ---- gráficos
    const porTipo = U.card(
      { title: 'Monto vigente por tipo de garantía', sub: 'UF · clic para ver las líneas en la base' },
      vig.length
        ? barras(
            tipos
              .filter((t) => vig.some((r) => r.gar === t))
              .map((t) => {
                const l = vig.filter((r) => r.gar === t)
                return { name: titulo(t), segs: [{ v: sum(l), color: colTipo(t) }], sub: `${l.length} · ${F.pct(sum(l), total)}`, go: { gar: t, estatus: 'Vigente' } }
              }),
          )
        : '<p class="note">Sin garantías vigentes para estos filtros.</p>',
    )
    const empL = F.uniq(vig.map((r) => r.emp)).sort((a, b) => sum(vig.filter((r) => r.emp === b)) - sum(vig.filter((r) => r.emp === a)))
    const porEmisor = U.card(
      { title: 'Monto vigente por emisor', sub: 'Aseguradora o banco · por tipo de garantía' },
      vig.length ? barras(empL.map((e) => ({ name: e, segs: segsTipo(vig.filter((r) => r.emp === e)), sub: F.pct(sum(vig.filter((r) => r.emp === e)), total), go: { emp: e, estatus: 'Vigente' } }))) + legTipo : '',
    )

    // calendario de vencimientos por trimestre
    const trim = (iso) => iso.slice(0, 4) + '-T' + (Math.floor((+iso.slice(5, 7) - 1) / 3) + 1)
    const conV = vig.filter((r) => r.vcto)
    let cal = ''
    if (conV.length) {
      const minV = conV.reduce((m, r) => (r.vcto < m ? r.vcto : m), conV[0].vcto)
      const a = trim(minV < hoy ? minV : hoy)
      const b = trim(conV.reduce((m, r) => (r.vcto > m ? r.vcto : m), ''))
      const qs = []
      for (let y = +a.slice(0, 4), q = +a.slice(-1); y * 10 + q <= +b.slice(0, 4) * 10 + +b.slice(-1); q === 4 ? (y++, (q = 1)) : q++) qs.push(y + '-T' + q)
      const tv = tipos.filter((t) => conV.some((r) => r.gar === t))
      cal = Charts.columns({
        labels: qs.map((q) => 'T' + q.slice(-1) + ' ' + q.slice(2, 4)),
        series: tv.map((t) => ({ name: titulo(t), color: colTipo(t), values: qs.map((q) => sum(conV.filter((r) => r.gar === t && trim(r.vcto) === q))) })),
        stacked: true,
        fmt: uf,
        axisFmt: ufAx,
        width: 1100,
        height: 260,
        showLast: false,
        label: 'Vencimientos de garantías vigentes por trimestre',
      })
      cal += legTipo
    }
    const calendario = U.card(
      { title: 'Calendario de vencimientos', sub: 'UF vigentes según el trimestre en que vencen · planificar renovaciones y endosos' },
      cal || '<p class="note">Sin fechas de vencimiento.</p>',
    )

    const proyL = F.uniq(vig.map((r) => r.proy)).sort((a, b) => sum(vig.filter((r) => r.proy === b)) - sum(vig.filter((r) => r.proy === a)))
    const porProy = U.card(
      { title: 'Monto vigente por proyecto', sub: 'UF · por tipo de garantía' },
      vig.length ? barras(proyL.map((p) => ({ name: p, segs: segsTipo(vig.filter((r) => r.proy === p)), sub: F.pct(sum(vig.filter((r) => r.proy === p)), total), go: { proy: p, estatus: 'Vigente' } }))) + legTipo : '',
    )

    // monto original (primera línea) vs vigente: lo liberado con endosos
    const evo = vig
      .map((r) => {
        const h = byGid.get(r.gid) || [r]
        const max = Math.max(...h.map((x) => x.monto || 0))
        return { r, max, lib: Math.max(0, max - (r.monto || 0)), n: h.length }
      })
      .sort((a, b) => b.max - a.max)
    const liberado = evo.reduce((s, e) => s + e.lib, 0)
    const endosos = U.card(
      { title: 'Monto liberado con endosos', sub: `Monto máximo del historial vs monto vigente · liberado ${uf(liberado)} (${F.pct(liberado, liberado + total)})` },
      evo.length
        ? barras(
            evo.map((e) => ({
              name: `${e.r.proy} · ${titulo(e.r.gar)}`,
              segs: [
                { v: e.r.monto || 0, color: colTipo(e.r.gar), title: 'Vigente: ' + uf(e.r.monto) },
                { v: e.lib, color: CTX, title: 'Liberado: ' + uf(e.lib) },
              ],
              val: F.int(e.r.monto),
              sub: e.lib ? `de ${F.int(e.max)}` : e.n > 1 ? 'sin cambio' : '1 línea',
              title: `${e.r.proy} · ${e.r.gar} N° ${e.r.num}: vigente ${uf(e.r.monto)} · máximo ${uf(e.max)} · ${e.n} ${e.n === 1 ? 'línea' : 'líneas'} en el historial`,
              go: { q: e.r.num },
            })),
          ) +
          Charts.legend([
            { name: 'Vigente (color del tipo)', color: TIPO_COL[0] },
            { name: 'Liberado con endosos', color: CTX },
          ])
        : '',
    )

    // ---- tablas
    const vRow = (r) => {
      const d = diasA(r.vcto, hoy)
      const cls = d != null && d < 0 ? 'ng' : d != null && d <= 180 ? 'warn' : ''
      return U.goRow(
        { q: r.num },
        `<td>${esc(r.inm)}<small>${esc(r.proy)}</small></td><td>${esc(titulo(r.gar))}<small>${esc(r.doc)}</small></td><td>${esc(r.emp)}<small>N° ${esc(r.num)}</small></td><td>${esc(r.aseg)}</td>
        <td class="n">${F.int(r.monto)}</td><td class="n">${r.costo == null ? '' : F.dec2(r.costo)}</td><td class="n">${F.fecha(r.ini)}</td><td class="n">${F.fecha(r.vcto)}</td>
        <td class="n"><span class="gr-d ${cls}">${d == null ? '' : d < 0 ? 'vencida' : F.int(d)}</span></td><td class="n">${r.endosos > 1 ? r.endoso + ' de ' + r.endosos : '1'}</td><td>${esc(r.obs)}</td>`,
        { title: 'Ver el historial de esta garantía en la base' },
      )
    }
    const tVig = U.card(
      { title: 'Garantías vigentes', sub: 'Ordenadas por vencimiento · días hasta el vencimiento desde la fecha de corte · clic para ver su historial' },
      `<div class="tbox"><table class="bi-tb gr-tb" style="min-width:1250px"><thead><tr><th>Inmobiliaria / proyecto</th><th>Garantía</th><th>Emisor / número</th><th>Asegurado</th><th class="n">Monto UF</th><th class="n">Costo UF</th><th class="n">Inicio</th><th class="n">Vcto.</th><th class="n">Días</th><th class="n">Línea</th><th>Obs.</th></tr></thead><tbody>${
        vig.map(vRow).join('') || U.emptyRow(11)
      }</tbody><tfoot><tr><td colspan="4">Total vigente</td><td class="n">${F.int(total)}</td><td class="n">${F.dec2(costo)}</td><td colspan="5"></td></tr></tfoot></table></div>`,
    )

    // resumen proyecto × tipo (como la tabla dinámica del Excel)
    const tv = tipos.filter((t) => vig.some((r) => r.gar === t))
    const tProy = U.card(
      { title: 'Resumen por proyecto y garantía', sub: 'UF vigentes' },
      `<div class="tbox"><table class="bi-tb" style="min-width:${360 + tv.length * 150}px"><thead><tr><th>Proyecto</th>${tv.map((t) => `<th class="n">${esc(titulo(t))}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>${proyL
        .map((p) => {
          const l = vig.filter((r) => r.proy === p)
          return U.goRow(
            { proy: p, estatus: 'Vigente' },
            `<td>${esc(p)}</td>${tv.map((t) => `<td class="n">${sum(l.filter((r) => r.gar === t)) ? F.int(sum(l.filter((r) => r.gar === t))) : ''}</td>`).join('')}<td class="n"><b>${F.int(sum(l))}</b></td>`,
          )
        })
        .join('')}</tbody><tfoot><tr><td>Total</td>${tv.map((t) => `<td class="n">${F.int(sum(vig.filter((r) => r.gar === t)))}</td>`).join('')}<td class="n">${F.int(total)}</td></tr></tfoot></table></div>`,
    )

    const tGest = gest.length
      ? U.card(
          { title: 'Garantías en gestión', sub: 'En trámite (tabla EN GESTION del Excel) · no suman al monto vigente' },
          `<div class="tbox"><table class="bi-tb" style="min-width:980px"><thead><tr><th>Inmobiliaria / proyecto</th><th>Objetivo</th><th>Documento</th><th>Asegurado</th><th class="n">Monto UF</th><th class="n">Inicio</th><th class="n">Vcto.</th><th class="n">Tasa</th><th class="n">Años</th><th class="n">Costo UF</th><th class="n">Costo $</th></tr></thead><tbody>${gest
            .map(
              (r) =>
                `<tr><td>${esc(r.inm)}<small>${esc(r.proy)}</small></td><td>${esc(titulo(r.gar))}</td><td>${esc(r.doc)}</td><td>${esc(r.aseg)}</td><td class="n">${F.int(r.monto)}</td><td class="n">${F.fecha(r.ini)}</td><td class="n">${F.fecha(
                  r.vcto,
                )}</td><td class="n">${tasaTxt(r.tasa)}</td><td class="n">${r.anios == null ? '' : F.dec2(r.anios)}</td><td class="n">${r.costo == null ? '' : F.int(r.costo)}</td><td class="n">${r.pesos == null ? '' : '$' + F.int(r.pesos)}</td></tr>`,
            )
            .join('')}</tbody><tfoot><tr><td colspan="4">Total en gestión</td><td class="n">${F.int(sum(gest))}</td><td colspan="4"></td><td class="n">${F.int(sum(gest, 'costo'))}</td><td class="n">$${F.int(sum(gest, 'pesos'))}</td></tr></tfoot></table></div>`,
        )
      : ''

    return `<div class="wrap">
      ${filtros}
      ${kpis}
      <div class="two">${porTipo}${porEmisor}</div>
      ${calendario}
      <div class="two">${porProy}${endosos}</div>
      ${tVig}
      ${tProy}
      ${tGest}
    </div>`
  }

  // ---------- base de datos: el historial completo, con las columnas del Excel ----------
  const fmt = {
    num: (k) => (r) => (r[k] == null ? '' : k === 'tasa' ? tasaTxt(r[k]) : k === 'monto' ? F.int(r[k]) : F.dec2(r[k])),
    date: (k) => (r) => F.fecha(r[k]),
  }
  const columns = [
    ...FIELDS.map(([k, label, type]) => ({
      key: k,
      label: k === 'respaldo' ? 'DOC' : k === 'dias' ? 'DÍAS' : label,
      wrap: k === 'obs' || k === 'proy' || k === 'aseg',
      ...(type === 'num' ? { num: true, cell: fmt.num(k), value: (r) => r[k] } : type === 'date' ? { cell: fmt.date(k) } : {}),
      ...(k === 'estatus' ? { cell: (r) => (r.vig ? '<span class="pill">Vigente</span>' : esc(r.estatus)) } : {}),
    })),
    { key: 'endoso', label: 'Línea del historial', num: true, value: (r) => r.endoso, cell: (r) => `${r.endoso} de ${r.endosos}` },
    { key: 'fila', label: 'Fila Excel', num: true, value: (r) => r.fila, cell: (r) => String(r.fila) },
  ]

  MDA.registerModule({
    id: 'garantias',
    label: 'Garantías',
    section: 'FINANZAS',
    hint: 'Sube el Informe de Garantías (hoja POLIZAS). Cada carga reemplaza la base completa: el Excel ya trae el historial de endosos (una línea por endoso, la última con ESTATUS «Vigente»).',
    upload: 'single',
    parse,
    extraMeta: (rows) => {
      const vig = rows.filter((r) => r.t === 'pol' && r.vig)
      return { vigentes: vig.length, montoVigente: sum(vig) }
    },
    stamp(meta) {
      const e = meta.extra || {}
      return { ok: true, html: `Corte <b>${F.fecha(meta.corte)}</b> · ${F.int(e.vigentes)} vigentes por ${uf(e.montoVigente)} · cargada ${F.fechaHora(meta.cargado)}` }
    },
    report: { init: () => ({ inm: '', gar: '', emp: '', aseg: '' }), render },
    base: {
      prep: (rows) => rows.filter((r) => r.t === 'pol'),
      filters: [
        { type: 'select', name: 'estatus', label: 'Estatus', flex: '0 1 160px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.estatus))) },
        { type: 'select', name: 'inm', label: 'Inmobiliaria', flex: '1 1 190px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.inm))) },
        { type: 'select', name: 'proy', label: 'Proyecto', flex: '1 1 190px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.proy))) },
        { type: 'select', name: 'gar', label: 'Garantía', flex: '1 1 190px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.gar))) },
        { type: 'select', name: 'emp', label: 'Emisor', flex: '0 1 170px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.emp))) },
        { type: 'text', name: 'q', label: 'Número, asegurado u obs.', flex: '1 1 200px', placeholder: 'Buscar' },
      ],
      match: (r, f) =>
        (!f.estatus || r.estatus === f.estatus) &&
        (!f.inm || r.inm === f.inm) &&
        (!f.proy || r.proy === f.proy) &&
        (!f.gar || r.gar === f.gar) &&
        (!f.emp || r.emp === f.emp) &&
        (!f.q || F.contains(r.num, f.q) || F.contains(r.aseg, f.q) || F.contains(r.obs, f.q)),
      count: (rows) => {
        const g = new Set(rows.map((r) => r.gid)).size
        const v = rows.filter((r) => r.vig)
        return `${F.int(rows.length)} ${rows.length === 1 ? 'línea' : 'líneas'} · ${F.int(g)} ${g === 1 ? 'garantía' : 'garantías'} · vigente ${uf(sum(v))}`
      },
      minWidth: 2100,
      defaultSort: { key: 'fila', dir: 1 },
      columns,
    },
  })

  MDA.garantias = { parse, historial }
})((window.MDA = window.MDA || {}))
