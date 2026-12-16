/* Tesorería › Pagos: planilla Registro de Pagos (hoja “Informe Pago”). */
;(function (MDA) {
  const { X, F, U } = MDA
  const { esc } = U
  const { col, txt, num, toIso, hasValue } = X

  const PAGOS_REQUIRED = ['EMPRESA', 'RUT EMPRESA', 'PROVEEDOR', 'MONTO A PAGAR', 'FECHA PAGO', 'GLOSA', 'ESTADO']

  /** Estados conocidos; otros (ANULADO, PROVISION, NOMINA, BOTON PAGO…) van a “Otros estados”. */
  const estadoGrupo = (e) => (e === 'PAGADO' ? 'PAGADO' : e === 'PENDIENTE' ? 'PENDIENTE' : 'OTROS')

  /** Una misma empresa aparece con distinta escritura: se agrupa por RUT y se usa el nombre más frecuente. */
  function unificarEmpresas(rows) {
    const cnt = new Map()
    for (const r of rows) {
      const c = cnt.get(r.remp) || new Map()
      c.set(r.emp, (c.get(r.emp) || 0) + 1)
      cnt.set(r.remp, c)
    }
    const nm = new Map()
    for (const [k, c] of cnt) nm.set(k, [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0])
    for (const r of rows) r.emp = nm.get(r.remp)
  }

  function parse(wb) {
    const t = X.findTable(wb, PAGOS_REQUIRED, { preferSheet: /informe\s*pago/i })
    const rows = t.rows
      .filter((r) => txt(col(r, 'EMPRESA')) && txt(col(r, 'RUT EMPRESA')))
      .map((r) => {
        const monto = num(col(r, 'MONTO A PAGAR'))
        const ufv = num(col(r, 'UF FECHA'))
        const mu = col(r, 'MONTO UF')
        const uf = hasValue(mu) ? num(mu) : ufv ? monto / ufv : 0
        return {
          emp: txt(col(r, 'EMPRESA')),
          remp: txt(col(r, 'RUT EMPRESA')),
          fir: txt(col(r, 'FIRMAS')),
          prov: txt(col(r, 'PROVEEDOR')),
          rprov: txt(col(r, 'RUT PROVEEDOR')).replace(/^-$/, ''),
          num: txt(col(r, 'N° DOCUMENTO')).replace(/^-$/, ''),
          monto,
          fp: toIso(col(r, 'FECHA PAGO')),
          glosa: txt(col(r, 'GLOSA')).toUpperCase(),
          est: txt(col(r, 'ESTADO')).toUpperCase() || 'SIN ESTADO',
          com: txt(col(r, 'COMENTARIO')),
          ufv,
          uf: Math.round(uf * 1e4) / 1e4,
        }
      })
    if (!rows.length) throw new X.ParseError('La hoja “Informe Pago” no tiene registros.')
    unificarEmpresas(rows)
    const pag = rows.filter((r) => r.est === 'PAGADO').reduce((s, r) => s + r.monto, 0)
    const pen = rows.filter((r) => r.est === 'PENDIENTE')
    const total = rows.reduce((s, r) => s + r.monto, 0)
    return {
      rows,
      resumen: `${F.int(rows.length)} registros · total ${F.money(total)} · pagado ${F.money(pag)} · ${pen.length} pendientes por ${F.money(pen.reduce((s, r) => s + r.monto, 0))}`,
    }
  }

  // ---------- cálculos ----------
  const valor = (r, m) => (m === 'uf' ? r.uf : r.monto)
  function agrupar(rows, m, key, name) {
    const map = new Map()
    for (const r of rows) {
      const k = key(r)
      let a = map.get(k)
      if (!a) map.set(k, (a = { k, name: name(r), n: 0, pag: 0, pen: 0, otr: 0, t: 0 }))
      const v = valor(r, m)
      a.n++
      a.t += v
      const g = estadoGrupo(r.est)
      if (g === 'PAGADO') a.pag += v
      else if (g === 'PENDIENTE') a.pen += v
      else a.otr += v
    }
    return [...map.values()].sort((x, y) => y.t - x.t)
  }
  const totales = (rows, m) => agrupar(rows, m, () => 't', () => 'Total')[0] || { k: 't', name: 'Total', n: 0, pag: 0, pen: 0, otr: 0, t: 0 }

  /** Rango de fechas de un período relativo a la fecha de corte. */
  function rangoPeriodo(p, corte) {
    const y = +corte.slice(0, 4)
    const m = +corte.slice(5, 7)
    if (p === 'mes') return [`${y}-${F.pad(m)}-01`, `${y}-${F.pad(m)}-31`]
    if (p === 'ano') return [`${y}-01-01`, `${y}-12-31`]
    if (p === '12m') {
      const d = new Date(Date.UTC(y, m - 12, 1))
      return [`${d.getUTCFullYear()}-${F.pad(d.getUTCMonth() + 1)}-01`, `${y}-${F.pad(m)}-31`]
    }
    return ['', '']
  }

  const estCls = (e) => (e === 'PAGADO' ? 'ok' : e === 'PENDIENTE' ? 'pend' : 'oth')

  // ---------- informe ----------
  function render(data, u) {
    const corte = data.meta.corte
    const all = data.rows
    const fmt = (v) => (u.cur === 'uf' ? F.uf(v) : F.money(v))
    const emps = U.memo(data, 'emps', () => agrupar(all, 'clp', (r) => r.remp, (r) => r.emp).sort((a, b) => a.name.localeCompare(b.name, 'es')))
    const firmas = U.memo(data, 'firmas', () => F.uniq(all.map((r) => r.fir)))
    const rows = all.filter((r) => (!u.emp || r.remp === u.emp) && (!u.fir || r.fir === u.fir) && F.inRange(r.fp, u.d1, u.d2))
    const tot = totales(rows, u.cur)
    const nPag = rows.filter((r) => r.est === 'PAGADO').length
    const nPen = rows.filter((r) => r.est === 'PENDIENTE').length
    const ufPag = rows.filter((r) => r.est === 'PAGADO').reduce((s, r) => s + r.uf, 0)
    const byEmp = agrupar(rows, u.cur, (r) => r.remp, (r) => r.emp)
    const byGl = agrupar(rows, u.cur, (r) => r.glosa, (r) => r.glosa)
    const byEst = agrupar(rows, u.cur, (r) => r.est, (r) => r.est)
    const byMes = agrupar(rows.filter((r) => r.fp), u.cur, (r) => r.fp.slice(0, 7), (r) => r.fp.slice(0, 7)).sort((a, b) => (a.k < b.k ? -1 : 1))
    const maxM = Math.max(1, ...byMes.map((a) => a.pag + a.pen + a.otr))
    const glMax = Math.max(1, ...byGl.map((a) => a.t))
    const pend = rows.filter((r) => r.est === 'PENDIENTE').sort((a, b) => (a.fp < b.fp ? -1 : 1))
    const nBenef = new Set(rows.map((r) => r.rprov || r.prov)).size
    const top = byGl[0]
    const P = [
      ['todo', 'Todo'],
      ['ano', 'Año ' + corte.slice(0, 4)],
      ['12m', 'Últimos 12 meses'],
      ['mes', F.MES[+corte.slice(5, 7) - 1] + ' ' + corte.slice(0, 4)],
    ]
    const base = (x) => ({ remp: u.emp, fir: u.fir, d1: u.d1, d2: u.d2, ...x })

    const meses = byMes.length
      ? `<div class="months" role="img" aria-label="Pagos por mes, columnas apiladas pagado y pendiente">${byMes
          .map(
            (a) => `<div class="mo" title="${esc(`${F.MES[+a.k.slice(5) - 1]} ${a.k.slice(0, 4)} · pagado ${fmt(a.pag + a.otr)} · pendiente ${fmt(a.pen)}`)}"><div class="col">
              <div style="height:${(Math.max(0, a.pen) / maxM) * 100}%;background:var(--warn)"></div>
              <div style="height:${(Math.max(0, a.pag + a.otr) / maxM) * 100}%;background:var(--acc)"></div>
            </div><span>${F.MES[+a.k.slice(5) - 1]}<br>${a.k.slice(2, 4)}</span></div>`,
          )
          .join('')}</div>`
      : '<p class="mute">Sin pagos en el período.</p>'

    return `<div class="wrap">
      ${U.bar([
        U.field('Empresa', U.select('emp', u.emp, emps.map((e) => [e.k, e.name + ' · ' + e.k]), { all: 'Todas las empresas' }), '1 1 280px'),
        U.field('Firmas', U.select('fir', u.fir, U.opts(firmas), { all: 'Todas' }), '0 1 150px'),
        U.field('Período', U.seg('per', u.per, P, 'Período')),
        U.field('Desde', U.input('d1', u.d1, { type: 'date' }), '0 1 160px'),
        U.field('Hasta', U.input('d2', u.d2, { type: 'date' }), '0 1 160px'),
        U.field('Moneda', U.seg('cur', u.cur, [['clp', '$'], ['uf', 'UF']], 'Moneda')),
      ])}
      ${U.kpis([
        U.kpi('Obligaciones pagadas', fmt(tot.pag), F.int(nPag) + ' pagos' + (u.cur === 'clp' ? ' · ' + F.uf(ufPag) : '')),
        U.kpi('Pendiente de pago', fmt(tot.pen), F.int(nPen) + ' obligaciones', 'warn'),
        U.kpi('Empresas con pagos', F.int(byEmp.length), F.int(nBenef) + ' beneficiarios'),
        U.kpi('Mayor glosa', top ? esc(top.name) : '–', top ? fmt(top.t) + ' · ' + F.pct(top.t, tot.t) : '', 'small'),
      ])}
      <div class="two">
        ${U.card(
          { title: 'Pagos por mes', sub: 'Pagado y pendiente según fecha de pago' },
          meses + U.legend([{ color: 'var(--acc)', label: 'Pagado' + (tot.otr ? ' y otros' : '') }, { color: 'var(--warn)', label: 'Pendiente' }]),
        )}
        ${U.card(
          { title: 'Por estado', sub: 'Clic para ver el detalle' },
          `<table><thead><tr><th>Estado</th><th class="n">N°</th><th class="n">Monto</th><th class="n">%</th></tr></thead><tbody>${byEst
            .map((a) =>
              U.goRow(
                base({ est: a.k }),
                `<td><span class="st ${estCls(a.k)}">${esc(a.k)}</span>${estadoGrupo(a.k) === 'OTROS' ? '<small class="mute"> · otros estados</small>' : ''}</td><td class="n">${F.int(a.n)}</td><td class="n"><b>${fmt(a.t)}</b></td><td class="n">${F.pct(a.t, tot.t)}</td>`,
              ),
            )
            .join('')}</tbody><tfoot><tr><td>Total</td><td class="n">${F.int(tot.n)}</td><td class="n">${fmt(tot.t)}</td><td class="n">100 %</td></tr></tfoot></table>`,
        )}
      </div>
      ${U.card(
        { title: 'Obligaciones por empresa', sub: byEmp.length + ' empresas · clic para ver pagos' },
        `<div class="scroll"><table><thead><tr><th>Empresa</th><th>RUT</th><th class="n">N°</th><th class="n">Pagado</th><th class="n">Pendiente</th>${tot.otr ? '<th class="n">Otros estados</th>' : ''}<th class="n">Total</th></tr></thead><tbody>${byEmp
          .map((a) =>
            U.goRow(
              base({ remp: a.k }),
              `<td>${esc(a.name)}</td><td class="nowrap">${esc(a.k)}</td><td class="n">${F.int(a.n)}</td><td class="n">${fmt(a.pag)}</td><td class="n${a.pen ? ' warn b' : ''}">${a.pen ? fmt(a.pen) : '–'}</td>${
                tot.otr ? `<td class="n">${a.otr ? fmt(a.otr) : '–'}</td>` : ''
              }<td class="n"><b>${fmt(a.t)}</b></td>`,
            ),
          )
          .join('')}</tbody><tfoot><tr><td colspan="2">Total</td><td class="n">${F.int(tot.n)}</td><td class="n">${fmt(tot.pag)}</td><td class="n">${fmt(tot.pen)}</td>${
          tot.otr ? `<td class="n">${fmt(tot.otr)}</td>` : ''
        }<td class="n">${fmt(tot.t)}</td></tr></tfoot></table></div>`,
      )}
      ${U.card(
        { title: 'Obligaciones por glosa', sub: byGl.length + ' glosas · clic para ver pagos' },
        `<div class="tbox"><table><thead><tr><th>Glosa</th><th class="n">N°</th><th class="n">Pagado</th><th class="n">Pendiente</th><th class="n">Total</th><th style="min-width:180px">% del total</th></tr></thead><tbody>${byGl
          .map((a) =>
            U.goRow(
              base({ glosa: a.k }),
              `<td>${esc(a.name)}</td><td class="n">${F.int(a.n)}</td><td class="n">${fmt(a.pag)}</td><td class="n${a.pen ? ' warn b' : ''}">${a.pen ? fmt(a.pen) : '–'}</td><td class="n"><b>${fmt(a.t)}</b></td><td>${U.hbar(a.t, glMax, F.pct(a.t, tot.t))}</td>`,
            ),
          )
          .join('')}</tbody></table></div>`,
      )}
      ${U.card(
        { title: 'Pendientes de pago', sub: F.int(pend.length) + ' obligaciones · ' + fmt(tot.pen) + ' · en naranjo, fecha anterior al corte' },
        pend.length
          ? `<div class="tbox"><table style="min-width:980px"><thead><tr><th>Fecha pago</th><th>Empresa</th><th>Proveedor</th><th>Glosa</th><th class="n">Monto</th><th>Comentario</th></tr></thead><tbody>${pend
              .map(
                (r) =>
                  `<tr><td class="n${r.fp && r.fp < corte ? ' warn b' : ''}">${F.fecha(r.fp)}</td><td>${esc(r.emp)}</td><td>${esc(r.prov)}</td><td>${esc(r.glosa)}</td><td class="n"><b>${fmt(valor(r, u.cur))}</b></td><td>${esc(r.com)}</td></tr>`,
              )
              .join('')}</tbody></table></div>`
          : '<p class="mute">No hay pagos pendientes en este filtro.</p>',
      )}
    </div>`
  }

  MDA.registerModule({
    id: 'pagos',
    label: 'Pagos',
    section: 'TESORERÍA',
    hint: 'Sube la planilla de Registro de Pagos (Registro_Pagos_*.xlsx, hoja “Informe Pago”).',
    upload: 'single',
    parse,
    calc: { estadoGrupo, unificarEmpresas, agrupar, totales, rangoPeriodo, valor },
    report: {
      init: () => ({ emp: '', fir: '', per: 'todo', d1: '', d2: '', cur: 'clp' }),
      render,
      /** Elegir un período rellena las fechas; cambiar una fecha deja el período en "personalizado". */
      onChange(u, key, data) {
        if (key === 'per') [u.d1, u.d2] = rangoPeriodo(u.per, data.meta.corte)
        if (key === 'd1' || key === 'd2') u.per = ''
      },
    },
    base: {
      filters: [
        {
          type: 'select',
          name: 'remp',
          label: 'Empresa · RUT empresa',
          flex: '1 1 280px',
          options: (rows) =>
            agrupar(rows, 'clp', (r) => r.remp, (r) => r.emp)
              .sort((a, b) => a.name.localeCompare(b.name, 'es'))
              .map((a) => [a.k, a.name + ' · ' + a.k]),
        },
        { type: 'text', name: 'prov', label: 'Proveedor / beneficiario', flex: '1 1 220px', placeholder: 'Nombre o RUT', suggest: (r) => r.prov },
        { type: 'select', name: 'glosa', label: 'Glosa', flex: '1 1 220px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.glosa))) },
        { type: 'select', name: 'est', label: 'Estado', flex: '0 1 150px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.est))) },
        { type: 'select', name: 'fir', label: 'Firmas', flex: '0 1 130px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.fir))) },
        { type: 'text', name: 'num', label: 'N° documento', flex: '0 1 140px' },
        { type: 'date', name: 'd1', label: 'Fecha pago desde', flex: '0 1 160px' },
        { type: 'date', name: 'd2', label: 'Fecha pago hasta', flex: '0 1 160px' },
        { type: 'text', name: 'com', label: 'Comentario contiene', flex: '1 1 200px' },
      ],
      match: (r, f) =>
        (!f.remp || r.remp === f.remp) &&
        (F.contains(r.prov, f.prov) || F.rutContains(r.rprov, f.prov)) &&
        (!f.glosa || r.glosa === f.glosa) &&
        (!f.est || r.est === f.est) &&
        (!f.fir || r.fir === f.fir) &&
        F.contains(r.num, f.num) &&
        F.inRange(r.fp, f.d1, f.d2) &&
        F.contains(r.com, f.com),
      count: (rows) => F.int(rows.length) + ' pagos · ' + F.money(rows.reduce((s, r) => s + r.monto, 0)) + ' · ' + F.uf(rows.reduce((s, r) => s + r.uf, 0)),
      minWidth: 1600,
      defaultSort: { key: 'fp', dir: -1 },
      columns: [
        { key: 'fp', label: 'Fecha pago', cell: (r) => F.fecha(r.fp) },
        { key: 'emp', label: 'Empresa', wrap: true },
        { key: 'remp', label: 'RUT empresa' },
        { key: 'fir', label: 'Firmas', cell: (r) => `<span class="pill">${esc(r.fir)}</span>` },
        { key: 'prov', label: 'Proveedor', wrap: true },
        { key: 'rprov', label: 'RUT proveedor' },
        { key: 'num', label: 'N° doc.', num: true },
        { key: 'monto', label: 'Monto $', num: true, cell: (r) => `<b>${F.money(r.monto)}</b>` },
        { key: 'uf', label: 'Monto UF', num: true, cell: (r) => F.dec2(r.uf) },
        { key: 'glosa', label: 'Glosa', wrap: true },
        { key: 'est', label: 'Estado', cell: (r) => `<span class="st ${estCls(r.est)}">${esc(r.est)}</span>` },
        { key: 'com', label: 'Comentario', wrap: true },
      ],
    },
  })
})((window.MDA = window.MDA || {}))
