/* Tesorería › Cierre de Saldos: Informe de Cierre de Saldos mensual (histórico acumulativo). */
;(function (MDA) {
  const { X, F, U } = MDA
  const { esc } = U
  const { txt, num, toIso } = X

  // ---------- lectura ----------
  /** Banco normalizado: sin sufijos “1”, “2”, “USD”; Itau → Itaú; Banco Chile → Banco de Chile. */
  function bancoNormalizado(ent) {
    let x = txt(ent)
    for (let i = 0; i < 3; i++) x = x.replace(/\s+(USD|\d+)$/i, '').trim()
    if (/ita[uú]/i.test(x)) x = 'Banco Itaú'
    if (/^(banco\s+)?chile$/i.test(x)) x = 'Banco de Chile'
    if (/^bco\.?\s+/i.test(x)) x = x.replace(/^bco\.?\s+/i, 'Banco ')
    return x
  }
  const accountKey = (r) => r.rut + '|' + r.ent + '|' + r.cta

  const ymOf = (v) => {
    if (typeof v === 'number') return v > 30000 && v < 80000 && Number.isInteger(v) ? toIso(v).slice(0, 7) : ''
    if (v instanceof Date) return toIso(v).slice(0, 7)
    return /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$|^\d{4}-\d{2}-\d{2}/.test(txt(v)) ? toIso(v).slice(0, 7) : ''
  }

  /** Título de sección: una sola celda con texto “Bancos …” (no una fila de datos como “Banco Santander 1”). */
  function sectionTitle(cells) {
    const filled = cells.filter(Boolean)
    if (filled.length !== 1) return null
    const t = filled[0]
    if (!/^bancos\s/i.test(t) && !/gestora|inmobiliaria/i.test(t)) return null
    if (/\s(\d+|usd)$/i.test(t)) return null
    return /gestora/i.test(t) ? 'Gestora' : /inmobiliaria/i.test(t) ? 'Inmobiliaria' : t.replace(/^bancos?\s+/i, '')
  }

  /** Serie diaria (fecha, valor) de una hoja; toma el último valor de cada mes. */
  function cierrePorMes(grid) {
    const pts = []
    for (const r of grid) {
      if (!r) continue
      const i = r.findIndex((x) => (typeof x === 'number' && Number.isInteger(x) && x > 30000 && x < 80000) || (typeof x === 'string' && /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(x.trim())))
      if (i < 0) continue
      const d = toIso(r[i])
      const v = r.slice(i + 1).find((x) => typeof x === 'number' || (typeof x === 'string' && /\d/.test(x)))
      const n = v == null ? 0 : num(v)
      if (d && n > 0) pts.push([d, n])
    }
    pts.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    const out = new Map()
    for (const [d, v] of pts) out.set(d.slice(0, 7), v)
    return out
  }

  function parse(wb, fileName = '') {
    const sn = wb.SheetNames.find((n) => /cierre\s*mensual\s*saldos/i.test(n)) || wb.SheetNames.find((n) => /cierre\s*mensual/i.test(n))
    if (!sn) throw new X.ParseError((fileName ? fileName + ': ' : '') + 'no se encontró la hoja “Cierre Mensual Saldos”.')
    const grid = X.sheetGrid(wb, sn)
    const rows = []
    let grp = ''
    let hdr = null
    for (const r of grid) {
      if (!r) continue
      const cells = r.map((x) => txt(x))
      const title = sectionTitle(cells)
      if (title) {
        grp = title
        hdr = null
        continue
      }
      const up = cells.map((x) => x.toUpperCase())
      const iR = up.indexOf('RUT')
      if (iR >= 0 && up.includes('EMPRESA')) {
        const months = []
        r.forEach((x, i) => {
          const m = ymOf(x)
          if (m) months.push([i, m])
        })
        hdr = { rut: iR, emp: up.indexOf('EMPRESA'), ent: up.findIndex((x) => x.startsWith('ENTIDAD')), cta: up.findIndex((x) => x.startsWith('CUENTA')), months }
        continue
      }
      if (!hdr) continue
      const rut = cells[hdr.rut]
      if (!rut || !/\d/.test(rut)) {
        if (/^totales?$/i.test(cells.find(Boolean) || '')) hdr = null
        continue
      }
      const ent = hdr.ent >= 0 ? cells[hdr.ent] : ''
      for (const [i, mes] of hdr.months) {
        const v = r[i]
        // celda vacía = la cuenta no existía ese mes (no es cero)
        if (v == null || (typeof v === 'string' && (!v.trim() || v.trim() === '-'))) continue
        rows.push({
          mes,
          g: grp || 'Sin grupo',
          rut,
          emp: cells[hdr.emp].toUpperCase(),
          ent,
          ban: bancoNormalizado(ent),
          cta: (hdr.cta >= 0 ? cells[hdr.cta] : '') || 'Sin N°',
          saldo: num(v),
        })
      }
    }
    if (!rows.length) throw new X.ParseError((fileName ? fileName + ': ' : '') + 'la hoja de cierre no tiene saldos.')
    const fc = rows.reduce((x, r) => (r.mes > x ? r.mes : x), '')
    const meses = F.uniq(rows.map((r) => r.mes))
    // UF (diaria) y dólar observado (días hábiles): último valor de cada mes
    const ufS = wb.SheetNames.find((n) => /^\s*uf\s*$/i.test(n))
    const usS = wb.SheetNames.find((n) => /d[oó]lar/i.test(n))
    const ufM = ufS ? cierrePorMes(X.sheetGrid(wb, ufS)) : new Map()
    const usM = usS ? cierrePorMes(X.sheetGrid(wb, usS)) : new Map()
    const ind = {}
    for (const m of meses) if (ufM.has(m) || usM.has(m)) ind[m] = { uf: ufM.get(m) ?? null, usd: usM.get(m) ?? null }
    const nCtas = new Set(rows.filter((r) => r.mes === fc).map(accountKey)).size
    return {
      rows: rows.map((r) => ({ ...r, fc })),
      ind,
      fc,
      corteSugerido: fc,
      extra: { ind },
      resumen: `${meses.length} meses (${F.mesCorto(meses[0])} a ${F.mesCorto(fc)}) · ${nCtas} cuentas al cierre de ${F.mesLargo(fc)}`,
    }
  }

  /**
   * Histórico acumulativo. Clave = RUT + entidad + cuenta + mes. Si un mes ya existe, prevalece
   * el archivo cuyo último mes es más reciente (a igualdad, el que se está cargando): ese mes se
   * toma completo desde ese archivo.
   */
  function mergeHistorico(old, add) {
    const all = [...old.map((r) => ({ r, nuevo: false })), ...add.map((r) => ({ r, nuevo: true }))]
    const win = new Map()
    for (const { r, nuevo } of all) {
      const w = win.get(r.mes)
      if (!w || r.fc > w.fc || (r.fc === w.fc && nuevo && !w.nuevo)) win.set(r.mes, { fc: r.fc, nuevo })
    }
    const seen = new Set()
    const out = []
    for (const { r, nuevo } of all) {
      const w = win.get(r.mes)
      if (r.fc !== w.fc || nuevo !== w.nuevo) continue
      const k = accountKey(r) + '|' + r.mes
      if (seen.has(k)) continue
      seen.add(k)
      out.push(r)
    }
    return out.sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : 0))
  }

  // ---------- cálculos ----------
  const conv = (v, mes, cur, ind) => {
    if (cur === 'clp') return v
    const d = ind[mes] && ind[mes][cur]
    return d ? v / d : null
  }
  const sumMes = (rows, mes, f = () => true) => rows.reduce((s, r) => (r.mes === mes && f(r) ? s + r.saldo : s), 0)
  function mesAnterior(meses, mes) {
    const i = meses.indexOf(mes)
    return i > 0 ? meses[i - 1] : ''
  }
  const mismoMesAnoAnterior = (mes) => +mes.slice(0, 4) - 1 + mes.slice(4)

  /** Saldo por empresa en el mes elegido (a) y el de comparación (b). */
  function porEmpresa(rows, mes, cmp) {
    const E = new Map()
    for (const r of rows) {
      if (r.mes !== mes && r.mes !== cmp) continue
      const k = r.rut + '|' + r.emp
      let e = E.get(k)
      if (!e) E.set(k, (e = { k, rut: r.rut, emp: r.emp, g: r.g, n: 0, a: 0, b: 0 }))
      if (r.mes === mes) {
        e.a += r.saldo
        e.n++
      } else e.b += r.saldo
    }
    return [...E.values()]
  }

  /** Cuentas con el mismo saldo en los últimos 3 meses hasta `mes`, y cuántos meses seguidos llevan así. */
  function sinMovimiento(rows, meses, mes) {
    const i = meses.indexOf(mes)
    if (i < 2) return []
    const idx = new Map()
    for (const r of rows) idx.set(accountKey(r) + '|' + r.mes, r)
    const out = []
    for (const r of rows) {
      if (r.mes !== mes) continue
      let n = 0
      for (let j = i; j >= 0; j--) {
        const x = idx.get(accountKey(r) + '|' + meses[j])
        if (x && x.saldo === r.saldo) n++
        else break
      }
      if (n >= 3) out.push({ r, n })
    }
    return out.sort((a, b) => b.n - a.n || Math.abs(b.r.saldo) - Math.abs(a.r.saldo))
  }

  // ---------- informe ----------
  const GC = { Gestora: 'var(--gest)', Inmobiliaria: 'var(--acc)' }
  const gColor = (g, i) => GC[g] || ['#E39B4F', '#16A34A'][i % 2]

  /** Rango del gráfico de evolución: por defecto los últimos 12 meses. */
  function rango(meses, u) {
    const r1 = u.d1 && meses.includes(u.d1) ? u.d1 : meses[Math.max(0, meses.length - 12)]
    const r2 = u.d2 && meses.includes(u.d2) ? u.d2 : meses[meses.length - 1]
    return [r1, r2]
  }

  function render(data, u) {
    const all = data.rows
    const ind = (data.meta.extra && data.meta.extra.ind) || {}
    const meses = U.memo(data, 'meses', () => F.uniq(all.map((r) => r.mes)))
    const grps = U.memo(data, 'grps', () => F.uniq(all.map((r) => r.g)))
    const mes = u.mes && meses.includes(u.mes) ? u.mes : meses[meses.length - 1]
    let cmp = u.cmp === 'yoy' ? mismoMesAnoAnterior(mes) : u.cmp === 'custom' ? u.cmpMes : mesAnterior(meses, mes)
    if (!meses.includes(cmp)) cmp = ''
    const rows = all.filter((r) => (!u.g || r.g === u.g) && (!u.emp || r.rut + '|' + r.emp === u.emp) && (!u.ban || r.ban === u.ban))
    const cv = (v, m) => conv(v, m, u.cur, ind)
    const fmt = (v) => (v == null ? '–' : u.cur === 'uf' ? F.uf(v) : u.cur === 'usd' ? F.usd(v) : F.money(v))
    const abbr = (v) => (v == null ? '' : u.cur === 'clp' ? '$' + F.int(v / 1e6) + ' MM' : u.cur === 'uf' ? 'UF ' + F.int(v) : 'US$ ' + F.int(v / 1e3) + ' mil')
    const Var = (a, b) => {
      if (a == null || b == null) return '–'
      const d = a - b
      if (Math.abs(d) < 0.5 && u.cur === 'clp') return `<span class="vneu">${fmt(0)}</span>`
      if (Math.abs(d) < 0.005) return `<span class="vneu">${fmt(0)}</span>`
      return `<span class="${d < 0 ? 'ng' : 'pos'}">${(d > 0 ? '+' : '') + fmt(d)}</span>`
    }
    const VarP = (a, b) => {
      const t = F.varPct(a, b)
      if (t === '–' || t === '0 %') return `<span class="vneu">${t}</span>`
      return `<span class="${t.startsWith('-') ? 'ng' : 'pos'}">${t}</span>`
    }

    const cur = rows.filter((r) => r.mes === mes)
    const totS = sumMes(rows, mes)
    const T = cv(totS, mes)
    const Tp = cmp ? cv(sumMes(rows, cmp), cmp) : null
    const ix = ind[mes] || { uf: null, usd: null }

    // evolución
    const [r1, r2] = rango(meses, u)
    const rng = meses.filter((m) => m >= r1 && m <= r2)
    const evo = rng.map((m) => ({ m, v: grps.map((g) => cv(sumMes(rows, m, (r) => r.g === g), m) || 0), t: cv(sumMes(rows, m), m) }))
    const maxE = Math.max(1, ...evo.map((e) => e.v.reduce((s, x) => s + Math.max(0, x), 0)))

    // por empresa
    const emps = porEmpresa(rows, mes, cmp)
      .map((e) => ({ ...e, va: cv(e.a, mes), vb: cmp ? cv(e.b, cmp) : null }))
      .sort((x, y) => (u.ord === 'var' ? (x.va ?? 0) - (x.vb ?? 0) - ((y.va ?? 0) - (y.vb ?? 0)) : (y.va ?? 0) - (x.va ?? 0)))
    const maxV = Math.max(1, ...emps.map((e) => Math.abs((e.va ?? 0) - (e.vb ?? 0))))

    // bancos
    const B = new Map()
    for (const r of cur) {
      const b = B.get(r.ban) || { ban: r.ban, n: 0, s: 0 }
      b.n++
      b.s += r.saldo
      B.set(r.ban, b)
    }
    const banks = [...B.values()].sort((x, y) => y.s - x.s)
    const maxB = Math.max(1, ...banks.map((b) => b.s))

    // ranking
    const conSaldo = emps.filter((e) => e.n)
    const top = [...conSaldo].sort((x, y) => y.a - x.a).slice(0, 5)
    const topSum = top.reduce((s, e) => s + e.a, 0)
    let acc = 0

    // histórico por empresa
    const MX = new Map()
    for (const r of rows) {
      if (!rng.includes(r.mes)) continue
      const k = r.rut + '|' + r.emp
      let e = MX.get(k)
      if (!e) MX.set(k, (e = { k, emp: r.emp, g: r.g, v: {}, acc: new Map() }))
      e.v[r.mes] = (e.v[r.mes] || 0) + r.saldo
      const ak = r.ent + ' · ' + r.cta
      const a = e.acc.get(ak) || {}
      a[r.mes] = (a[r.mes] || 0) + r.saldo
      e.acc.set(ak, a)
    }
    const last = rng[rng.length - 1]
    const mx = grps.map((g) => ({ g, list: [...MX.values()].filter((e) => e.g === g).sort((x, y) => (y.v[last] || 0) - (x.v[last] || 0)) })).filter((x) => x.list.length)
    const open = new Set(u.open)
    const mcell = (v, m) => `<td class="n">${v == null ? '' : fmt(cv(v, m))}</td>`
    const mcells = (get) => rng.map((m) => mcell(get(m), m)).join('')

    const still = sinMovimiento(rows, meses, mes)
    const i3 = meses.indexOf(mes)
    const last3 = i3 >= 2 ? meses.slice(i3 - 2, i3 + 1) : []

    const empOpts = U.memo(data, 'empOpts', () =>
      F.uniq(all.map((r) => r.rut + '|' + r.emp))
        .map((k) => [k, k.split('|')[1]])
        .sort((a, b) => a[1].localeCompare(b[1], 'es')),
    )
    const mesOpts = [...meses].reverse().map((m) => [m, F.mesLargo(m)])
    const banOpts = U.memo(data, 'banOpts', () => U.opts(F.uniq(all.map((r) => r.ban))))
    const mini = (name, value, label) =>
      `<select class="mini" data-k="${name}" id="k-${name}" aria-label="${label}">${meses.map((m) => `<option value="${m}"${m === value ? ' selected' : ''}>${F.mesCorto(m)}</option>`).join('')}</select>`

    const histBody =
      mx
        .map(
          ({ g, list }) =>
            `<tr class="grp"><td>${esc(g)}s</td>${mcells((m) => list.reduce((s, e) => s + (e.v[m] || 0), 0))}</tr>` +
            list
              .map((e) => {
                const op = open.has(e.k)
                return (
                  U.actRow('open', e.k, `<td><span class="tw" aria-hidden="true">${op ? '−' : '+'}</span>${esc(e.emp)}</td>${mcells((m) => e.v[m])}`, { title: op ? 'Ocultar cuentas' : 'Ver cuentas' }) +
                  (op ? [...e.acc.entries()].map(([ak, v]) => `<tr class="sub"><td>${esc(ak)}</td>${mcells((m) => v[m])}</tr>`).join('') : '')
                )
              })
              .join(''),
        )
        .join('') + `<tr class="grp"><td>Total</td>${mcells((m) => sumMes(rows, m))}</tr>`

    return `<div class="wrap">
      ${U.bar([
        U.field('Mes de cierre', U.select('mes', mes, mesOpts, { all: null }), '0 1 190px'),
        U.field(
          'Comparar con',
          U.select(
            'cmp',
            u.cmp,
            [
              ['prev', 'Mes anterior'],
              ['yoy', 'Mismo mes año anterior'],
              ['custom', 'Otro mes…'],
            ],
            { all: null },
          ),
          '0 1 210px',
        ),
        u.cmp === 'custom' ? U.field('Mes a comparar', U.select('cmpMes', u.cmpMes, mesOpts, { all: 'Elegir…' }), '0 1 190px') : '',
        U.field('Grupo', U.select('g', u.g, grps.map((g) => [g, g + 's'])), '0 1 170px'),
        U.field('Empresa', U.select('emp', u.emp, empOpts, { all: 'Todas' }), '1 1 240px'),
        U.field('Banco', U.select('ban', u.ban, banOpts), '0 1 190px'),
        U.field('Moneda', U.seg('cur', u.cur, [['clp', '$'], ['uf', 'UF'], ['usd', 'USD']], 'Moneda')),
      ])}
      <p class="ctx">Valores al cierre de ${F.mesLargo(mes)}${ix.uf ? ` · UF $${F.dec2(ix.uf)}` : ' · UF sin dato'}${ix.usd ? ` · Dólar observado $${F.dec2(ix.usd)}` : ' · dólar sin dato'}${
        cmp ? ` · comparado con ${F.mesLargo(cmp)}` : ' · sin mes de comparación disponible'
      }</p>
      ${U.kpis([
        U.kpi('Saldo total cuentas corrientes', fmt(T), `${cur.length} cuentas${cmp ? ` · var. ${Var(T, Tp)} (${VarP(T, Tp)})` : ''}`),
        ...grps.map((g) => {
          const a = cv(sumMes(rows, mes, (r) => r.g === g), mes)
          const b = cmp ? cv(sumMes(rows, cmp, (r) => r.g === g), cmp) : null
          return U.kpi(esc(g) + 's', fmt(a), `${F.pct(sumMes(rows, mes, (r) => r.g === g), totS)} del total${cmp ? ` · ${VarP(a, b)} vs ${F.mesCorto(cmp)}` : ''}`)
        }),
        U.kpi('Equivalencias', `${ix.uf ? F.uf(totS / ix.uf) : 'UF –'}<br>${ix.usd ? F.usd(totS / ix.usd) : 'US$ –'}`, 'Saldo de ' + F.mesCorto(mes), 'small'),
      ])}
      ${U.card(
        {
          title: 'Evolución del saldo al cierre de cada mes',
          sub: `<span style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap">Desde ${mini('d1', r1, 'Desde')} hasta ${mini('d2', r2, 'Hasta')}</span>`,
        },
        `<div class="evo">${evo
          .map(
            (e) =>
              `<button type="button" data-k="mes" data-v="${e.m}" class="ev${e.m === mes ? ' sel' : e.m === cmp ? ' cmp' : ''}" aria-pressed="${e.m === mes}" aria-label="${esc(`${F.mesLargo(e.m)}: ${fmt(e.t)}`)}" title="${esc(
                `${F.mesLargo(e.m)}: ${fmt(e.t)}`,
              )}"><span class="et">${abbr(e.t)}</span><div class="ec">${grps
                .map((g, i) => ({ g, i, v: e.v[i] }))
                .reverse()
                .map(({ g, i, v }) => `<div style="height:${(Math.max(0, v) / maxE) * 100}%;background:${gColor(g, i)}"></div>`)
                .join('')}</div><span class="el">${F.mesCorto(e.m)}</span></button>`,
          )
          .join('')}</div>` +
          U.legend([
            ...grps.map((g, i) => ({ color: gColor(g, i), label: esc(g) + 's' })),
            { color: 'var(--acc)', outline: true, label: 'Mes seleccionado' },
            { color: '#E39B4F', dashed: true, label: 'Mes de comparación' },
            { label: 'Clic en una barra para elegir el mes' },
          ]),
      )}
      ${U.card(
        { title: `Saldo y variación por empresa · ${cmp ? F.mesCorto(cmp) + ' → ' : ''}${F.mesCorto(mes)}`, sub: U.seg('ord', u.ord, [['saldo', 'Por saldo'], ['var', 'Por variación']], 'Ordenar') },
        `<div class="scroll"><table class="cmp2" style="min-width:1100px"><thead><tr><th>Grupo</th><th>Empresa</th><th class="n">N° cuentas</th><th class="n">Saldo ${F.mesCorto(cmp)}</th><th class="n">Saldo ${F.mesCorto(
          mes,
        )}</th><th class="n">Variación $</th><th class="n">Var. %</th><th class="dist">Variación (verde sube · rojo baja)</th></tr></thead><tbody>${emps
          .map((e) => {
            const d = (e.va ?? 0) - (e.vb ?? 0)
            const bar = cmp && Math.abs(d) > 0.5 ? `<div class="${d < 0 ? 'down' : 'up'}" style="width:${(Math.abs(d) / maxV) * 50}%;${d < 0 ? 'right' : 'left'}:50%"></div>` : ''
            return U.goRow(
              { rut: e.rut, m1: cmp || mes, m2: mes },
              `<td><span class="pill">${esc(e.g)}</span></td><td class="emp" title="${esc(e.emp)}">${esc(e.emp)}</td><td class="n">${e.n}</td><td class="n">${cmp ? fmt(e.vb) : '–'}</td><td class="n"><b>${fmt(e.va)}</b></td><td class="n">${
                cmp ? Var(e.va, e.vb) : '–'
              }</td><td class="n">${cmp ? VarP(e.va, e.vb) : '–'}</td><td class="dist"><div class="vbar">${bar}</div></td>`,
            )
          })
          .join('')}</tbody><tfoot><tr><td colspan="2">Totales</td><td class="n">${cur.length}</td><td class="n">${cmp ? fmt(Tp) : '–'}</td><td class="n">${fmt(T)}</td><td class="n">${cmp ? Var(T, Tp) : '–'}</td><td class="n">${
          cmp ? VarP(T, Tp) : '–'
        }</td><td></td></tr></tfoot></table></div>`,
      )}
      <div class="two">
        ${U.card(
          { title: 'Saldo por banco (exposición)', sub: F.mesLargo(mes) },
          `<table><thead><tr><th>Banco</th><th class="n">Cuentas</th><th class="n">Saldo</th><th class="n">% total</th><th style="min-width:120px"><span class="sr">Barra</span></th></tr></thead><tbody>${banks
            .map((b) =>
              U.goRow({ ban: b.ban, m1: mes, m2: mes }, `<td>${esc(b.ban)}</td><td class="n">${b.n}</td><td class="n"><b>${fmt(cv(b.s, mes))}</b></td><td class="n">${F.pct(b.s, totS)}</td><td>${U.hbar(b.s, maxB)}</td>`),
            )
            .join('')}</tbody><tfoot><tr><td>Totales</td><td class="n">${cur.length}</td><td class="n">${fmt(T)}</td><td class="n">100 %</td><td></td></tr></tfoot></table>`,
        )}
        ${U.card(
          { title: 'Ranking: 5 empresas con mayor saldo', sub: 'Concentración de la caja' },
          `<table><thead><tr><th>#</th><th>Empresa</th><th class="n">Saldo</th><th class="n">% total</th><th class="n">% acumulado</th></tr></thead><tbody>${top
            .map((e, i) => {
              acc += e.a
              return `<tr><td>${i + 1}</td><td>${esc(e.emp)}</td><td class="n"><b>${fmt(e.va)}</b></td><td class="n">${F.pct(e.a, totS)}</td><td class="n">${F.pct(acc, totS)}</td></tr>`
            })
            .join('')}</tbody></table>
          <p class="mute" style="margin-top:12px;font-size:13.5px">Las ${top.length} empresas con más saldo concentran el <b style="color:var(--ink)">${F.pct(topSum, totS)}</b> de la caja; las otras ${Math.max(
            0,
            conSaldo.length - top.length,
          )} suman el ${F.pct(totS - topSum, totS)}.</p>`,
        )}
      </div>
      ${U.card(
        { title: `Histórico por empresa (${F.mesCorto(rng[0])} a ${F.mesCorto(last)})`, sub: 'Clic en una empresa para ver sus cuentas' },
        `<div class="tbox"><table class="mx"><thead><tr><th>Empresa</th>${rng.map((m) => `<th class="n${m === mes ? ' msel' : ''}">${F.mesCorto(m)}</th>`).join('')}</tr></thead><tbody>${histBody}</tbody></table></div>`,
      )}
      ${U.card(
        { title: 'Cuentas sin movimiento', sub: last3.length ? `Mismo saldo en ${F.mesCorto(last3[0])}, ${F.mesCorto(last3[1])} y ${F.mesCorto(last3[2])}` : 'Se necesitan al menos 3 meses' },
        still.length
          ? `<div class="scroll"><table><thead><tr><th>RUT</th><th>Empresa</th><th>Entidad financiera</th><th>Cuenta corriente</th><th class="n">Saldo ${F.mesCorto(mes)}</th><th class="n">Meses seguidos con este saldo</th></tr></thead><tbody>${still
              .map(
                ({ r, n }) =>
                  `<tr><td>${esc(r.rut)}</td><td>${esc(r.emp)}</td><td>${esc(r.ent)}</td><td>${esc(r.cta)}</td><td class="n">${fmt(cv(r.saldo, mes))}</td><td class="n">${n}</td></tr>`,
              )
              .join('')}</tbody></table></div><p class="mute" style="margin-top:12px;font-size:13.5px">Cerrar cuentas inactivas ahorra comisiones de mantención.</p>`
          : '<p class="mute">No hay cuentas con el mismo saldo en los últimos 3 meses.</p>',
      )}
    </div>`
  }

  MDA.registerModule({
    id: 'cierre-saldos',
    label: 'Cierre de Saldos',
    section: 'TESORERÍA',
    hint: 'Sube el Informe de Cierre de Saldos (NN._Informe_de_Cierre_Saldos_<Mes>_<Año>.xlsx, hoja “Cierre Mensual Saldos”). Puedes subir varios meses o años, de una vez o en distintos días: se acumulan en un histórico.',
    upload: 'history',
    parse,
    merge: mergeHistorico,
    calc: { bancoNormalizado, cierrePorMes, mergeHistorico, conv, sumMes, mesAnterior, mismoMesAnoAnterior, porEmpresa, sinMovimiento },
    extraMeta(rows, parsed, ctx) {
      const ind = { ...((ctx.prev && ctx.prev.extra && ctx.prev.extra.ind) || {}) }
      // los indicadores del archivo más reciente prevalecen
      for (const p of [...parsed].sort((a, b) => String(a.corteSugerido).localeCompare(String(b.corteSugerido)))) Object.assign(ind, (p.extra && p.extra.ind) || {})
      const meses = F.uniq(rows.map((r) => r.mes))
      return { ind: Object.fromEntries(Object.entries(ind).filter(([m]) => meses.includes(m))), meses }
    },
    stamp(meta) {
      const ms = (meta.extra && meta.extra.meses) || []
      const a = ms[0]
      const b = ms[ms.length - 1]
      return {
        ok: ms.length > 0,
        html: `Último cierre: <b>${F.mesLargo(b)}</b> · histórico ${F.mesCorto(a)} a ${F.mesCorto(b)} (${ms.length} ${ms.length === 1 ? 'mes' : 'meses'}) · cargada ${F.fechaHora(meta.cargado)}`,
      }
    },
    report: {
      init: () => ({ mes: '', cmp: 'prev', cmpMes: '', g: '', emp: '', ban: '', cur: 'clp', d1: '', d2: '', ord: 'saldo', open: [] }),
      render,
      /** El rango del gráfico nunca queda invertido. */
      onChange(u, key, data) {
        const meses = F.uniq(data.rows.map((r) => r.mes))
        const [r1, r2] = rango(meses, u)
        if (key === 'd1' && r2 < u.d1) u.d2 = u.d1
        if (key === 'd2' && r1 > u.d2) u.d1 = u.d2
      },
      actions: {
        open: (u, k) => (u.open = u.open.includes(k) ? u.open.filter((x) => x !== k) : [...u.open, k]),
      },
    },
    base: {
      prep: (rows, meta) => {
        const ind = (meta.extra && meta.extra.ind) || {}
        return rows.map((r) => {
          const x = ind[r.mes]
          return { ...r, uf: x && x.uf ? r.saldo / x.uf : null, usd: x && x.usd ? r.saldo / x.usd : null }
        })
      },
      filters: [
        { type: 'select', name: 'g', label: 'Grupo', flex: '0 1 160px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.g))) },
        { type: 'select', name: 'emp', label: 'Empresa', flex: '1 1 260px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.emp))) },
        { type: 'text', name: 'rut', label: 'RUT empresa', flex: '0 1 150px', placeholder: '76.754.384-0' },
        { type: 'select', name: 'ban', label: 'Banco', flex: '0 1 190px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.ban))) },
        { type: 'select', name: 'ent', label: 'Entidad financiera', flex: '0 1 200px', options: (rows) => U.opts(F.uniq(rows.map((r) => r.ent))) },
        { type: 'text', name: 'cta', label: 'Cuenta corriente', flex: '0 1 160px' },
        { type: 'month', name: 'm1', label: 'Mes desde', flex: '0 1 170px' },
        { type: 'month', name: 'm2', label: 'Mes hasta', flex: '0 1 170px' },
      ],
      match: (r, f) =>
        (!f.g || r.g === f.g) &&
        (!f.emp || r.emp === f.emp) &&
        F.rutContains(r.rut, f.rut) &&
        (!f.ban || r.ban === f.ban) &&
        (!f.ent || r.ent === f.ent) &&
        F.contains(r.cta, f.cta) &&
        (!f.m1 || r.mes >= f.m1) &&
        (!f.m2 || r.mes <= f.m2),
      count: (rows) => {
        const ms = F.uniq(rows.map((r) => r.mes))
        return F.int(rows.length) + ' saldos · ' + ms.length + (ms.length === 1 ? ' mes · total ' + F.money(rows.reduce((s, r) => s + r.saldo, 0)) : ' meses')
      },
      minWidth: 1300,
      defaultSort: { key: 'mes', dir: -1 },
      columns: [
        { key: 'mes', label: 'Mes', cell: (r) => F.mesLargo(r.mes), value: (r) => r.mes },
        { key: 'g', label: 'Grupo', cell: (r) => `<span class="pill">${esc(r.g)}</span>` },
        { key: 'rut', label: 'RUT' },
        { key: 'emp', label: 'Empresa', wrap: true },
        { key: 'ent', label: 'Entidad financiera' },
        { key: 'ban', label: 'Banco' },
        { key: 'cta', label: 'Cuenta corriente' },
        { key: 'saldo', label: 'Saldo cierre', num: true, cell: (r) => `<b class="${r.saldo < 0 ? 'ng' : ''}">${F.money(r.saldo)}</b>` },
        { key: 'uf', label: 'Equivalente UF', num: true, cell: (r) => (r.uf == null ? '–' : F.dec2(r.uf)) },
        { key: 'usd', label: 'Equivalente USD', num: true, cell: (r) => (r.usd == null ? '–' : F.dec2(r.usd)) },
      ],
    },
  })
})((window.MDA = window.MDA || {}))
