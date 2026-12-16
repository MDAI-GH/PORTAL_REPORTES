/* Tesorería › Facturación y Cobranza: planilla de Contratos (hoja “Base”). */
;(function (MDA) {
  const { X, F, U } = MDA
  const { esc } = U
  const { projInfo, projName } = MDA.proyectos

  /** Las 32 columnas de la hoja “Base” (Tabla1), con los mismos nombres del Excel. [clave, encabezado, tipo] */
  const FC_COLS = [
    ['cu', 'CUOTAS', 'int'],
    ['pr', 'PROYECTO', 'text'],
    ['pc', 'PARTIDA CONTRATO', 'text'],
    ['tc', 'TIPO DE CONTRATO', 'text'],
    ['ge', 'GERENCIA (Centro de Costo)', 'text'],
    ['ar', 'AREA (Concepto 4)', 'text'],
    ['vc', 'VALOR CUOTA', 'uf'],
    ['vuf', 'Valor UF', 'uf'],
    ['mac', 'MONTO A COBRAR', 'clp'],
    ['ti', 'TIPO IMPTO', 'text'],
    ['em', 'EMPRESA', 'text'],
    ['fv', 'FECHA VENCIMIENTO', 'date'],
    ['mcr', 'MONTO COBRADO REAL', 'clp'],
    ['dif', 'DIFERENCIA', 'clp'],
    ['fp', 'FECHA PAGO', 'date'],
    ['mp2', 'MONTO REAL PAGADO 2', 'clp'],
    ['dif2', 'DIFERENCIA2', 'clp'],
    ['fp2', 'FECHA PAGO2', 'date'],
    ['mpt', 'MONTO PAGADO O+P', 'clp'],
    ['es', 'ESTADO', 'text'],
    ['es2', 'ESTADO 2', 'text'],
    ['ep', 'ESTADODE PAGO', 'text'],
    ['nv', 'NOTA DE VENTA', 'int'],
    ['fnv', 'F.EMISION NV', 'date'],
    ['fa', 'FACTURADO', 'int'],
    ['ffa', 'F.EMISION F', 'date'],
    ['an', 'AÑO', 'int'],
    ['me', 'MES', 'int'],
    ['ec', 'ESTADO CONTABILIDAD', 'text'],
    ['mco', 'MONTO CONCILIADO', 'clp'],
    ['spc', 'SALDO POR CONCILIAR', 'clp'],
    ['fco', 'FECHA CONCILIACION', 'date'],
  ]
  const FC_REQUIRED = ['CUOTAS', 'PROYECTO', 'VALOR CUOTA', 'FECHA VENCIMIENTO', 'ESTADO']

  /** Asocia cada columna esperada con el encabezado real (exacta primero, luego por prefijo). */
  function mapColumns(headers) {
    const used = new Set()
    const out = new Map()
    const L = headers.map((h) => [h, X.looseHeader(h)])
    for (const [k, h] of FC_COLS) {
      const e = L.find(([, l]) => l === X.looseHeader(h))
      if (e) {
        out.set(k, e[0])
        used.add(e[0])
      }
    }
    for (const [k, h] of FC_COLS) {
      if (out.has(k)) continue
      const lh = X.looseHeader(h)
      const e = L.find(([o, l]) => !used.has(o) && (l.startsWith(lh) || lh.startsWith(l)))
      if (e) {
        out.set(k, e[0])
        used.add(e[0])
      }
    }
    return out
  }

  /** Lee la hoja “Base” con los valores calculados guardados en cada celda. */
  function parse(wb) {
    const t = X.findTable(wb, FC_REQUIRED, { preferSheet: /^base$/i, loose: true })
    const map = mapColumns(t.headers)
    const get = (r, h) => (h ? r[h.toLowerCase().replace(/\s+/g, ' ')] : null)
    const rows = t.rows
      .filter((r) => X.txt(get(r, map.get('pr'))))
      .map((r) => {
        const o = {}
        for (const [k, , kind] of FC_COLS) {
          const v = get(r, map.get(k))
          if (kind === 'date') o[k] = X.toIso(v) || null
          else if (kind === 'text') o[k] = X.txt(v)
          else if (kind === 'int') o[k] = v == null || v === '' ? null : typeof v === 'number' ? v : X.txt(v)
          else o[k] = v == null || v === '' ? null : X.num(v)
        }
        o.pr = String(o.pr).toUpperCase()
        return o
      })
    if (!rows.length) throw new X.ParseError('La hoja Base no tiene cuotas (filas con PROYECTO).')
    const uf = rows.reduce((s, r) => s + (r.vc || 0), 0)
    const headers = Object.fromEntries(FC_COLS.map(([k, h]) => [k, map.get(k) || h]))
    return {
      rows,
      resumen: `${F.int(rows.length)} cuotas · contrato total UF ${F.dec2(uf)} · ${F.uniq(rows.map((r) => String(r.pr)))
        .map(projName)
        .join(', ')}`,
      extra: { columnas: headers },
    }
  }

  // ---------- cálculos ----------
  const n = (v) => (typeof v === 'number' ? v : Number(v) || 0)
  const canon = (s) => {
    const l = s.trim().toLowerCase()
    if (l === 'cobrado') return 'Cobrado'
    if (l === 'por cobrar') return 'Por cobrar'
    if (l === 'cobrado parcial') return 'Cobrado parcial'
    return s.trim()
  }

  /** Estados recalculados con la fecha de corte (en el Excel se usa HOY()). */
  function fcState(r, corte) {
    let es = canon(String(r.es || ''))
    if (!es) {
      const cob = n(r.mcr)
      const dif = n(r.dif)
      const p2 = n(r.mp2)
      es = cob !== 0 && (p2 !== 0 || dif === 0) ? 'Cobrado' : cob !== 0 && dif !== 0 && p2 === 0 ? 'Cobrado parcial' : 'Por cobrar'
    }
    const es2 = r.fv && String(r.fv) < corte ? 'Vencida' : 'Por vencer'
    const e = es.toLowerCase()
    const venc = es2 === 'Vencida'
    const ep =
      e === 'por cobrar' && venc
        ? 'Por cobrar vencida'
        : e === 'cobrado parcial' && venc
          ? 'Cobrado parcial vencida'
          : e === 'cobrado'
            ? 'Cobrado'
            : e === 'por cobrar'
              ? 'Por cobrar por vencer'
              : e === 'cobrado parcial'
                ? 'Cobrado parcial'
                : ''
    return { es, es2, ep }
  }
  const withState = (rows, corte) => rows.map((r) => ({ ...r, ...fcState(r, corte) }))
  const filled = (v) => v != null && v !== '' && v !== 0 && v !== '0'

  /**
   * Definiciones (equivalentes a las tablas dinámicas del Excel):
   * Contrato = Σ VALOR CUOTA · Cobrado = ESTADO “Cobrado” (UF cuota; $ = MONTO PAGADO O+P)
   * Vencido = ESTADO DE PAGO “Por cobrar vencida” (UF; $ = MONTO A COBRAR)
   * Notas de venta = NOTA DE VENTA no vacía · Facturado = FACTURADO no vacío.
   */
  function totals(rows) {
    const o = { n: 0, c: 0, cb: 0, cb$: 0, ve: 0, ve$: 0, pv: 0, ot: 0, nv: 0, nv$: 0, fa: 0, fa$: 0, nvsf: 0 }
    for (const r of rows) {
      const v = n(r.vc)
      const mac = n(r.mac)
      o.n++
      o.c += v
      if (r.es === 'Cobrado') {
        o.cb += v
        o.cb$ += n(r.mpt)
      } else if (r.ep === 'Por cobrar vencida') {
        o.ve += v
        o.ve$ += mac
      } else if (r.ep === 'Por cobrar por vencer') o.pv += v
      else o.ot += v
      if (filled(r.nv)) {
        o.nv += v
        o.nv$ += mac
      }
      if (filled(r.fa)) {
        o.fa += v
        o.fa$ += mac
      } else if (filled(r.nv)) o.nvsf += v
    }
    return o
  }
  function groupTotals(rows, key) {
    const m = new Map()
    for (const r of rows) {
      const k = key(r)
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(r)
    }
    return [...m.entries()].map(([k, rs]) => ({ k, ...totals(rs) })).sort((a, b) => b.c - a.c)
  }

  // ---------- informe ----------
  const C_COB = '#00327A'
  const C_PV = '#9DB6E3'
  const C_VEN = '#C2410C'
  const C_PAR = '#E39B4F'
  const pc = (a, b) => (b ? ((a / b) * 100).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' %' : '–')
  const ufs = (v) => 'UF ' + F.dec2(v)
  const logo = (src, name) =>
    `<div class="plogo">${
      src ? `<img src="${esc(src)}" alt="${esc('Logo ' + name)}" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><b hidden>${esc(name)}</b>` : `<b>${esc(name)}</b>`
    }</div>`

  function render(data, u) {
    const corte = data.meta.corte
    const all = U.memo(data, 'state', () => withState(data.rows, corte))
    const rows = all.filter((r) => (!u.pr || r.pr === u.pr) && (!u.em || r.em === u.em))
    const T = totals(rows)
    const byPr = groupTotals(rows, (r) => String(r.pr))
    const byPa = groupTotals(rows, (r) => String(r.tc || 'Sin partida'))
    const maxC = Math.max(1, ...byPa.map((o) => o.c))
    const hasPar = T.ot > 0.005
    const ST = [
      ['cb', 'Cobrado', C_COB, 'Cobrado'],
      ['pv', 'Por cobrar por vencer', C_PV, 'Por cobrar por vencer'],
      ['ve', 'Por cobrar vencido', C_VEN, 'Por cobrar vencida'],
      ...(hasPar ? [['ot', 'Cobrado parcial', C_PAR, '']] : []),
    ]
    const saldo = (o) => o.c - o.cb
    const segs = (o) => ST.map(([k, l, c]) => ({ v: o[k], color: c, title: `${l}: ${ufs(o[k])}`, text: pc(o[k], o.c), dark: k === 'pv' }))
    const worst = [...byPr].sort((a, b) => b.ve / (b.c || 1) - a.ve / (a.c || 1))[0]
    const topVen = [...byPa].sort((a, b) => b.ve - a.ve)[0]
    const maxPr = Math.max(1, ...byPr.map((p) => p.c))
    const base = (f) => ({ pr: u.pr, em: u.em, ...f })
    const prOpts = U.memo(data, 'prs', () => F.uniq(all.map((r) => String(r.pr))).map((p) => [p, projName(p)]))
    const emOpts = U.memo(data, 'ems', () => U.opts(F.uniq(all.map((r) => String(r.em)))))
    const H = ['Proyecto', 'Contrato UF', 'Cobrado UF', '% Cobrado', 'Vencido UF', '% Vencido', 'Notas venta UF', 'Facturado UF', 'Saldo no cobrado UF', 'Cobrado $', 'Vencido $', 'Notas venta $', 'Facturado $']
    const resumenCells = (x) =>
      `<td class="n">${F.dec2(x.c)}</td><td class="n">${F.dec2(x.cb)}</td><td class="n">${pc(x.cb, x.c)}</td><td class="n ng">${F.dec2(x.ve)}</td><td class="n">${pc(x.ve, x.c)}</td><td class="n">${F.dec2(x.nv)}</td><td class="n">${F.dec2(
        x.fa,
      )}</td><td class="n">${F.dec2(Math.max(0, saldo(x)))}</td><td class="n">${F.money(x.cb$)}</td><td class="n">${F.money(x.ve$)}</td><td class="n">${F.money(x.nv$)}</td><td class="n">${F.money(x.fa$)}</td>`

    return `<div class="wrap">
      ${U.bar([
        U.field('Proyecto', U.select('pr', u.pr, prOpts), '0 1 220px'),
        U.field('Empresa gestora', U.select('em', u.em, emOpts, { all: 'Todas' }), '0 1 220px'),
        `<p class="mute" style="flex:1 1 260px;margin-bottom:10px;font-size:13px">Vencido calculado al corte ${F.fecha(corte)}. Montos calculados desde la Base.</p>`,
      ])}
      ${U.kpis(
        [
          U.kpi('Contrato total (UF)', F.dec2(T.c), F.int(T.n) + ' cuotas'),
          U.kpi('Cobrado (UF)', F.dec2(T.cb), F.money(T.cb$)),
          U.kpi('Por cobrar vencido (UF)', F.dec2(T.ve), F.money(T.ve$), 'warn'),
          U.kpi('Notas de venta (UF)', F.dec2(T.nv), F.money(T.nv$)),
          U.kpi('Facturado (UF)', F.dec2(T.fa), F.money(T.fa$)),
          U.kpi('% cobrado / contrato', pc(T.cb, T.c), 'Saldo no cobrado ' + ufs(Math.max(0, saldo(T)))),
        ],
        true,
      )}
      <div class="projs">${byPr
        .map((x) => {
          const i = projInfo(x.k)
          return `<section class="card proj">${logo(i && i.logo, projName(x.k))}<div class="pinfo"><h3>${esc(projName(x.k))}</h3>${
            i
              ? `<span>${esc([i.ubicacion, i.estado].filter(Boolean).join(' · '))}</span><span>${esc(i.descripcion)}</span>`
              : '<span>Ficha pendiente (agregar en js/proyectos.js)</span>'
          }<div class="pbar" role="img" aria-label="${esc(`Avance: ${pc(x.cb, x.c)} cobrado, ${pc(x.ve, x.c)} vencido`)}"><div style="width:${(x.cb / (x.c || 1)) * 100}%;background:var(--acc)"></div><div style="width:${
            (x.ve / (x.c || 1)) * 100
          }%;background:var(--warn)"></div></div><small>${pc(x.cb, x.c)} cobrado · ${pc(x.ve, x.c)} vencido · contrato ${ufs(x.c)}</small></div></section>`
        })
        .join('')}</div>
      ${U.card(
        { title: 'Resumen por proyecto', sub: 'Montos en UF y $ · clic para ver las cuotas' },
        `<div class="scroll"><table style="min-width:1600px"><thead><tr>${H.map((h, i) => `<th class="${i ? 'n' : ''}">${h}</th>`).join('')}<th>Estado</th><th>Ubicación</th><th>Tipo proyecto</th></tr></thead><tbody>${byPr
          .map((x) => {
            const i = projInfo(x.k) || {}
            return U.goRow(base({ pr: x.k }), `<td><b>${esc(projName(x.k))}</b></td>${resumenCells(x)}<td>${esc(i.estado || '')}</td><td>${esc(i.ubicacion || '')}</td><td>${esc(i.tipo || '')}</td>`)
          })
          .join('')}</tbody><tfoot><tr><td>Total</td>${resumenCells(T).replace(' ng', '')}<td colspan="3"></td></tr></tfoot></table></div>`,
      )}
      ${U.card(
        { title: 'Contrato vs cobrado por proyecto (UF)' },
        `<div class="hbars" role="img" aria-label="Contrato y cobrado por proyecto en UF">${byPr
          .map(
            (x) =>
              `<div class="hrow"><div class="hl">${esc(projName(x.k))}</div><div class="hv"><div class="hbar"><div style="width:${(x.c / maxPr) * 100}%;background:var(--trkb)"></div><span>${ufs(x.c)}</span></div><div class="hbar"><div style="width:${
                (x.cb / maxPr) * 100
              }%;background:var(--acc)"></div><span>${ufs(x.cb)}</span></div></div></div>`,
          )
          .join('')}</div>` + U.legend([{ color: 'var(--trkb)', label: 'Contrato UF' }, { color: 'var(--acc)', label: 'Cobrado UF' }]),
      )}
      ${U.card(
        { title: 'Cobranza por partida (UF)', sub: 'Partida = tipo de contrato · clic para ver las cuotas' },
        `<div class="split"><div class="scroll"><table><thead><tr><th>Partida</th><th class="n">Contrato</th><th class="n">Cobrado</th><th class="n">Saldo sin cobrar</th><th class="n">% cobrado</th></tr></thead><tbody>${byPa
          .map((o) =>
            U.goRow(base({ tc: o.k }), `<td>${esc(o.k)}</td><td class="n">${F.dec2(o.c)}</td><td class="n"><b>${F.dec2(o.cb)}</b></td><td class="n">${F.dec2(Math.max(0, saldo(o)))}</td><td class="n">${pc(o.cb, o.c)}</td>`),
          )
          .join('')}</tbody><tfoot><tr><td>Total</td><td class="n">${F.dec2(T.c)}</td><td class="n">${F.dec2(T.cb)}</td><td class="n">${F.dec2(Math.max(0, saldo(T)))}</td><td class="n">${pc(T.cb, T.c)}</td></tr></tfoot></table></div>
        <div><h3 class="sub">Avance de cobro sobre el contrato</h3><div class="prog">${byPa
          .map(
            (o) =>
              `<div><div class="pl"><b>${esc(o.k)}</b><span>${pc(o.cb, o.c)}</span></div><div class="pt" style="width:${(o.c / maxC) * 100}%" role="img" aria-label="${esc(`${o.k}: ${pc(o.cb, o.c)} cobrado`)}"><div style="width:${
                o.c ? (o.cb / o.c) * 100 : 0
              }%"></div></div><div class="pv2">${ufs(o.cb)} cobrado de ${ufs(o.c)} contrato</div></div>`,
          )
          .join('')}</div>${U.legend([{ color: 'var(--acc)', label: 'Cobrado' }, { color: 'var(--trk)', label: 'Total del contrato (largo proporcional al mayor)' }])}</div></div>`,
      )}
      ${U.card(
        { title: 'Estado de pago por partida (UF)', sub: 'Al corte ' + F.fecha(corte) + ' · clic para ver las cuotas' },
        `<div class="stt">${ST.map(
          ([k, l, c, ep]) =>
            `<button type="button" class="sttb" data-go="${U.json(base(ep ? { ep } : { es: 'Cobrado parcial' }))}"><i style="background:${c}"></i><span>${l}</span><b>${ufs(T[k])}</b><small>${pc(T[k], T.c)} del contrato</small></button>`,
        ).join('')}<div class="sttb tot"><span>Saldo por cobrar</span><b>${ufs(T.pv + T.ve + T.ot)}</b><small>${pc(T.pv + T.ve + T.ot, T.c)} del contrato</small></div></div>
        ${U.stackBar(segs(T), { big: true, label: 'Estado de pago del contrato total' })}
        <div class="scroll" style="margin-top:18px"><table class="cmp"><thead><tr><th>Partida</th>${ST.map(([, l]) => `<th class="n">${l}</th>`).join(
          '',
        )}<th class="n">Saldo por cobrar</th><th class="n">Total contrato</th><th class="dist">Distribución (% del contrato de la partida)</th></tr></thead><tbody>${byPa
          .map((o) =>
            U.goRow(
              base({ tc: o.k }),
              `<td>${esc(o.k)}</td>${ST.map(([k]) => `<td class="n${k === 've' && o.ve ? ' ng' : ''}">${o[k] ? F.dec2(o[k]) : '–'}</td>`).join('')}<td class="n"><b>${F.dec2(o.pv + o.ve + o.ot)}</b></td><td class="n">${F.dec2(
                o.c,
              )}</td><td class="dist">${U.stackBar(segs(o), { label: 'Distribución ' + o.k })}</td>`,
            ),
          )
          .join('')}</tbody><tfoot><tr><td>Total</td>${ST.map(([k]) => `<td class="n">${F.dec2(T[k])}</td>`).join('')}<td class="n">${F.dec2(T.pv + T.ve + T.ot)}</td><td class="n">${F.dec2(T.c)}</td><td></td></tr></tfoot></table></div>
        ${U.legend([...ST.map(([, l, c]) => ({ color: c, label: l })), { label: 'Cada barra suma el 100 % del contrato de su partida' }])}`,
      )}
      ${U.card(
        { title: 'Lectura ejecutiva', sub: 'Calculada con los datos cargados' },
        `<ul class="exec">
          <li>Se ha cobrado <b>${ufs(T.cb)}</b> de un contrato total de ${ufs(T.c)} (<b>${pc(T.cb, T.c)}</b>); quedan ${ufs(Math.max(0, saldo(T)))} por cobrar, de los cuales ${ufs(T.pv)} aún no vencen.</li>
          <li>El vencido por cobrar suma <b>${ufs(T.ve)}</b> (${F.money(T.ve$)}).${worst && worst.ve > 0 ? ` ${esc(projName(worst.k))} tiene el mayor vencido relativo: ${pc(worst.ve, worst.c)} de su contrato.` : ''}</li>
          ${topVen && topVen.ve > 0 ? `<li>La partida con más vencido es <b>${esc(topVen.k)}</b>, con ${ufs(topVen.ve)} (${pc(topVen.ve, T.ve)} del vencido).</li>` : ''}
          <li>Se han emitido notas de venta por ${ufs(T.nv)} y facturas por ${ufs(T.fa)}${T.nvsf > 0.005 ? `; hay <b>${ufs(T.nvsf)}</b> en cuotas con nota de venta aún sin factura.` : '.'}</li>
        </ul>`,
      )}
    </div>`
  }

  // ---------- base de datos ----------
  const stCls = (v) => (/^cobrado$/i.test(v) ? 'ok' : /vencida/i.test(v) ? 'pend' : 'oth')
  const columns = FC_COLS.map(([k, h, kind]) => {
    const c = { key: k, label: h, num: kind !== 'text' && kind !== 'date' }
    if (kind === 'date') c.cell = (r) => F.fecha(r[k])
    else if (kind === 'uf') c.cell = (r) => (r[k] == null ? '' : F.dec2(r[k]))
    else if (kind === 'clp') c.cell = (r) => (r[k] == null ? '' : F.money(r[k]))
    else if (k === 'es' || k === 'ep') c.cell = (r) => (r[k] ? `<span class="st ${stCls(String(r[k]))}">${esc(r[k])}</span>` : '')
    else if (k === 'pr') c.cell = (r) => `<b>${esc(projName(String(r.pr)))}</b>`
    if (k === 'pc') c.wrap = true
    return c
  })
  const sel = (k) => (rows) => U.opts(F.uniq(rows.map((r) => String(r[k] ?? ''))))

  MDA.registerModule({
    id: 'facturacion',
    label: 'Facturación y Cobranza',
    section: 'TESORERÍA',
    hint: 'Sube la planilla de Contratos (Contratos_Ltda_V*.xlsm, hoja “Base”). Se leen los valores calculados guardados en cada celda; los estados se recalculan con la fecha de corte.',
    upload: 'single',
    parse,
    extraMeta: (_rows, parsed) => (parsed[0] && parsed[0].extra) || {},
    calc: { FC_COLS, mapColumns, fcState, withState, totals, groupTotals },
    report: { init: () => ({ pr: '', em: '' }), render },
    base: {
      // ESTADO 2 y ESTADO DE PAGO se recalculan con la fecha de corte (en el Excel usan HOY())
      prep: (rows, meta) => rows.map((r) => ({ ...r, ...fcState(r, meta.corte) })),
      filters: [
        { type: 'select', name: 'pr', label: 'Proyecto', flex: '0 1 160px', options: (rows) => F.uniq(rows.map((r) => String(r.pr))).map((p) => [p, projName(p)]) },
        { type: 'select', name: 'em', label: 'Empresa', flex: '0 1 170px', options: sel('em') },
        { type: 'select', name: 'tc', label: 'Tipo de contrato', flex: '1 1 220px', options: sel('tc') },
        { type: 'select', name: 'pc', label: 'Partida contrato', flex: '1 1 260px', options: sel('pc') },
        { type: 'select', name: 'ge', label: 'Gerencia', flex: '0 1 190px', options: sel('ge') },
        { type: 'select', name: 'ar', label: 'Área', flex: '0 1 190px', options: sel('ar') },
        { type: 'select', name: 'es', label: 'Estado', flex: '0 1 150px', options: sel('es') },
        { type: 'select', name: 'ep', label: 'Estado de pago', flex: '0 1 200px', options: sel('ep') },
        { type: 'select', name: 'ec', label: 'Estado contabilidad', flex: '0 1 190px', options: sel('ec') },
        { type: 'text', name: 'doc', label: 'N° nota de venta o factura', flex: '0 1 180px' },
        {
          type: 'choice',
          name: 'dk',
          label: 'Fecha según',
          flex: '0 1 180px',
          choices: [
            ['fv', 'Vencimiento'],
            ['fp', 'Pago'],
            ['fnv', 'Emisión NV'],
            ['ffa', 'Emisión factura'],
          ],
        },
        { type: 'date', name: 'd1', label: 'Desde', flex: '0 1 160px' },
        { type: 'date', name: 'd2', label: 'Hasta', flex: '0 1 160px' },
      ],
      match: (r, f) =>
        (!f.pr || r.pr === f.pr) &&
        (!f.em || r.em === f.em) &&
        (!f.tc || r.tc === f.tc) &&
        (!f.pc || r.pc === f.pc) &&
        (!f.ge || r.ge === f.ge) &&
        (!f.ar || r.ar === f.ar) &&
        (!f.es || r.es === f.es) &&
        (!f.ep || r.ep === f.ep) &&
        (!f.ec || r.ec === f.ec) &&
        (!f.doc || String(r.nv ?? '') === f.doc.trim() || String(r.fa ?? '') === f.doc.trim()) &&
        F.inRange(r[f.dk || 'fv'], f.d1, f.d2),
      count: (rows) => F.int(rows.length) + ' cuotas · UF ' + F.dec2(rows.reduce((s, r) => s + (r.vc || 0), 0)) + ' · a cobrar ' + F.money(rows.reduce((s, r) => s + (r.mac || 0), 0)),
      minWidth: 4200,
      defaultSort: { key: 'fv', dir: 1 },
      columns,
    },
  })
})((window.MDA = window.MDA || {}))
