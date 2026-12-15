import { Fragment, useMemo } from 'react'
import { Bar, Card, ClickRow, Field, HBar, Kpi, Kpis, Legend, Seg, Select } from '../../components/ui'
import { dec2, int, mesCorto, mesLargo, money, pct, uf, uniq, usd, varPct } from '../../lib/format'
import { usePersisted } from '../../lib/store'
import type { ReportProps } from '../types'
import { conv, mesAnterior, mismoMesAnoAnterior, porEmpresa, sinMovimiento, sumMes, type Moneda } from './calc'
import type { CsRow, Indicadores } from './parser'

const GC: Record<string, string> = { Gestora: 'var(--gest)', Inmobiliaria: 'var(--acc)' }
const gColor = (g: string, i: number) => GC[g] || ['#E39B4F', '#16A34A'][i % 2]

export function CierreSaldosReport({ data, goBase }: ReportProps<CsRow>) {
  const all = data.rows
  const ind = (data.meta.extra?.ind as Indicadores) || {}
  const meses = useMemo(() => uniq(all.map((r) => r.mes)), [all])
  const grps = useMemo(() => uniq(all.map((r) => r.g)), [all])
  const [u, setU] = usePersisted('inf:cierre', {
    mes: '',
    cmp: 'prev' as 'prev' | 'yoy' | 'custom',
    cmpMes: '',
    g: '',
    emp: '',
    ban: '',
    cur: 'clp' as Moneda,
    d1: '',
    d2: '',
    ord: 'saldo' as 'saldo' | 'var',
    open: [] as string[],
  })
  const mes = u.mes && meses.includes(u.mes) ? u.mes : meses[meses.length - 1]
  let cmp = u.cmp === 'yoy' ? mismoMesAnoAnterior(mes) : u.cmp === 'custom' ? u.cmpMes : mesAnterior(meses, mes)
  if (!meses.includes(cmp)) cmp = ''
  const rows = useMemo(() => all.filter((r) => (!u.g || r.g === u.g) && (!u.emp || r.rut + '|' + r.emp === u.emp) && (!u.ban || r.ban === u.ban)), [all, u.g, u.emp, u.ban])
  const cv = (v: number, m: string) => conv(v, m, u.cur, ind)
  const fmt = (v: number | null) => (v == null ? '–' : u.cur === 'uf' ? uf(v) : u.cur === 'usd' ? usd(v) : money(v))
  const abbr = (v: number | null) => (v == null ? '' : u.cur === 'clp' ? '$' + int(v / 1e6) + ' MM' : u.cur === 'uf' ? 'UF ' + int(v) : 'US$ ' + int(v / 1e3) + ' mil')
  const Var = ({ a, b }: { a: number | null; b: number | null }) => {
    if (a == null || b == null) return <>–</>
    const d = a - b
    if (Math.abs(d) < 0.5 && u.cur === 'clp') return <span className="vneu">{fmt(0)}</span>
    if (Math.abs(d) < 0.005) return <span className="vneu">{fmt(0)}</span>
    return <span className={d < 0 ? 'ng' : 'pos'}>{(d > 0 ? '+' : '') + fmt(d)}</span>
  }
  const VarP = ({ a, b }: { a: number | null; b: number | null }) => {
    const t = varPct(a, b)
    if (t === '–' || t === '0 %') return <span className="vneu">{t}</span>
    return <span className={t.startsWith('-') ? 'ng' : 'pos'}>{t}</span>
  }

  const cur = rows.filter((r) => r.mes === mes)
  const totS = sumMes(rows, mes)
  const T = cv(totS, mes)
  const Tp = cmp ? cv(sumMes(rows, cmp), cmp) : null
  const ix = ind[mes] || { uf: null, usd: null }

  // evolución
  const r1 = u.d1 && meses.includes(u.d1) ? u.d1 : meses[Math.max(0, meses.length - 12)]
  const r2 = u.d2 && meses.includes(u.d2) ? u.d2 : meses[meses.length - 1]
  const rng = meses.filter((m) => m >= r1 && m <= r2)
  const evo = rng.map((m) => ({ m, v: grps.map((g) => cv(sumMes(rows, m, (r) => r.g === g), m) || 0), t: cv(sumMes(rows, m), m) }))
  const maxE = Math.max(1, ...evo.map((e) => e.v.reduce((s, x) => s + Math.max(0, x), 0)))

  // por empresa
  const emps = porEmpresa(rows, mes, cmp)
    .map((e) => ({ ...e, va: cv(e.a, mes), vb: cmp ? cv(e.b, cmp) : null }))
    .sort((x, y) => (u.ord === 'var' ? (x.va ?? 0) - (x.vb ?? 0) - ((y.va ?? 0) - (y.vb ?? 0)) : (y.va ?? 0) - (x.va ?? 0)))
  const maxV = Math.max(1, ...emps.map((e) => Math.abs((e.va ?? 0) - (e.vb ?? 0))))

  // bancos
  const B = new Map<string, { ban: string; n: number; s: number }>()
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
  const MX = new Map<string, { k: string; emp: string; g: string; v: Record<string, number>; acc: Map<string, Record<string, number>> }>()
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
  const mx = grps
    .map((g) => ({ g, list: [...MX.values()].filter((e) => e.g === g).sort((x, y) => (y.v[last] || 0) - (x.v[last] || 0)) }))
    .filter((x) => x.list.length)
  const open = new Set(u.open)
  const mcell = (v: number | undefined, m: string) => <td className="n">{v == null ? '' : fmt(cv(v, m))}</td>

  const still = sinMovimiento(rows, meses, mes)
  const i3 = meses.indexOf(mes)
  const last3 = i3 >= 2 ? meses.slice(i3 - 2, i3 + 1) : []

  const empOpts = uniq(all.map((r) => r.rut + '|' + r.emp))
    .map((k) => [k, k.split('|')[1]] as [string, string])
    .sort((a, b) => a[1].localeCompare(b[1], 'es'))
  const mesOpts = [...meses].reverse().map((m) => [m, mesLargo(m)] as [string, string])

  return (
    <div className="wrap">
      <Bar>
        <Field label="Mes de cierre" flex="0 1 190px">
          <Select value={mes} onChange={(m) => setU({ ...u, mes: m })} options={mesOpts} all={null} />
        </Field>
        <Field label="Comparar con" flex="0 1 210px">
          <Select
            value={u.cmp}
            onChange={(c) => setU({ ...u, cmp: c as typeof u.cmp })}
            all={null}
            options={[
              ['prev', 'Mes anterior'],
              ['yoy', 'Mismo mes año anterior'],
              ['custom', 'Otro mes…'],
            ]}
          />
        </Field>
        {u.cmp === 'custom' && (
          <Field label="Mes a comparar" flex="0 1 190px">
            <Select value={u.cmpMes} onChange={(cmpMes) => setU({ ...u, cmpMes })} options={mesOpts} all="Elegir…" />
          </Field>
        )}
        <Field label="Grupo" flex="0 1 170px">
          <Select value={u.g} onChange={(g) => setU({ ...u, g })} options={grps.map((g) => [g, g + 's'])} />
        </Field>
        <Field label="Empresa" flex="1 1 240px">
          <Select value={u.emp} onChange={(emp) => setU({ ...u, emp })} options={empOpts} all="Todas" />
        </Field>
        <Field label="Banco" flex="0 1 190px">
          <Select value={u.ban} onChange={(ban) => setU({ ...u, ban })} options={uniq(all.map((r) => r.ban)).map((b) => [b, b])} />
        </Field>
        <Field label="Moneda">
          <Seg label="Moneda" value={u.cur} onChange={(c) => setU({ ...u, cur: c })} options={[['clp', '$'], ['uf', 'UF'], ['usd', 'USD']]} />
        </Field>
      </Bar>
      <p className="ctx">
        Valores al cierre de {mesLargo(mes)}
        {ix.uf ? ` · UF $${dec2(ix.uf)}` : ' · UF sin dato'}
        {ix.usd ? ` · Dólar observado $${dec2(ix.usd)}` : ' · dólar sin dato'}
        {cmp ? ` · comparado con ${mesLargo(cmp)}` : ' · sin mes de comparación disponible'}
      </p>
      <Kpis>
        <Kpi
          label="Saldo total cuentas corrientes"
          value={fmt(T)}
          sub={
            <>
              {cur.length} cuentas
              {cmp && (
                <>
                  {' '}
                  · var. <Var a={T} b={Tp} /> (<VarP a={T} b={Tp} />)
                </>
              )}
            </>
          }
        />
        {grps.map((g) => {
          const a = cv(sumMes(rows, mes, (r) => r.g === g), mes)
          const b = cmp ? cv(sumMes(rows, cmp, (r) => r.g === g), cmp) : null
          return (
            <Kpi
              key={g}
              label={g + 's'}
              value={fmt(a)}
              sub={
                <>
                  {pct(sumMes(rows, mes, (r) => r.g === g), totS)} del total
                  {cmp && (
                    <>
                      {' '}
                      · <VarP a={a} b={b} /> vs {mesCorto(cmp)}
                    </>
                  )}
                </>
              }
            />
          )
        })}
        <Kpi
          label="Equivalencias"
          tone="small"
          value={
            <>
              {ix.uf ? uf(totS / ix.uf) : 'UF –'}
              <br />
              {ix.usd ? usd(totS / ix.usd) : 'US$ –'}
            </>
          }
          sub={'Saldo de ' + mesCorto(mes)}
        />
      </Kpis>
      <Card
        title="Evolución del saldo al cierre de cada mes"
        sub={
          <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            Desde
            <select className="mini" aria-label="Desde" value={r1} onChange={(e) => setU({ ...u, d1: e.target.value, d2: r2 < e.target.value ? e.target.value : u.d2 })}>
              {meses.map((m) => (
                <option key={m} value={m}>
                  {mesCorto(m)}
                </option>
              ))}
            </select>
            hasta
            <select className="mini" aria-label="Hasta" value={r2} onChange={(e) => setU({ ...u, d2: e.target.value, d1: r1 > e.target.value ? e.target.value : u.d1 })}>
              {meses.map((m) => (
                <option key={m} value={m}>
                  {mesCorto(m)}
                </option>
              ))}
            </select>
          </span>
        }
      >
        <div className="evo">
          {evo.map((e) => (
            <button
              key={e.m}
              type="button"
              className={'ev' + (e.m === mes ? ' sel' : e.m === cmp ? ' cmp' : '')}
              aria-pressed={e.m === mes}
              aria-label={`${mesLargo(e.m)}: ${fmt(e.t)}`}
              title={`${mesLargo(e.m)}: ${fmt(e.t)}`}
              onClick={() => setU({ ...u, mes: e.m })}
            >
              <span className="et">{abbr(e.t)}</span>
              <div className="ec">
                {grps
                  .map((g, i) => ({ g, i, v: e.v[i] }))
                  .reverse()
                  .map(({ g, i, v }) => (
                    <div key={g} style={{ height: (Math.max(0, v) / maxE) * 100 + '%', background: gColor(g, i) }} />
                  ))}
              </div>
              <span className="el">{mesCorto(e.m)}</span>
            </button>
          ))}
        </div>
        <Legend
          items={[
            ...grps.map((g, i) => ({ color: gColor(g, i), label: g + 's' })),
            { color: 'var(--acc)', outline: true, label: 'Mes seleccionado' },
            { color: '#E39B4F', dashed: true, label: 'Mes de comparación' },
            { label: 'Clic en una barra para elegir el mes' },
          ]}
        />
      </Card>
      <Card
        title={`Saldo y variación por empresa · ${cmp ? mesCorto(cmp) + ' → ' : ''}${mesCorto(mes)}`}
        sub={<Seg label="Ordenar" value={u.ord} onChange={(ord) => setU({ ...u, ord })} options={[['saldo', 'Por saldo'], ['var', 'Por variación']]} />}
      >
        <div className="scroll">
          <table className="cmp2" style={{ minWidth: 1100 }}>
            <thead>
              <tr>
                <th>Grupo</th>
                <th>Empresa</th>
                <th className="n">N° cuentas</th>
                <th className="n">Saldo {mesCorto(cmp)}</th>
                <th className="n">Saldo {mesCorto(mes)}</th>
                <th className="n">Variación $</th>
                <th className="n">Var. %</th>
                <th className="dist">Variación (verde sube · rojo baja)</th>
              </tr>
            </thead>
            <tbody>
              {emps.map((e) => {
                const d = (e.va ?? 0) - (e.vb ?? 0)
                return (
                  <ClickRow key={e.k} onOpen={() => goBase({ rut: e.rut, m1: cmp || mes, m2: mes })}>
                    <td>
                      <span className="pill">{e.g}</span>
                    </td>
                    <td className="emp" title={e.emp}>
                      {e.emp}
                    </td>
                    <td className="n">{e.n}</td>
                    <td className="n">{cmp ? fmt(e.vb) : '–'}</td>
                    <td className="n">
                      <b>{fmt(e.va)}</b>
                    </td>
                    <td className="n">{cmp ? <Var a={e.va} b={e.vb} /> : '–'}</td>
                    <td className="n">{cmp ? <VarP a={e.va} b={e.vb} /> : '–'}</td>
                    <td className="dist">
                      <div className="vbar">
                        {cmp && Math.abs(d) > 0.5 && <div className={d < 0 ? 'down' : 'up'} style={{ width: (Math.abs(d) / maxV) * 50 + '%', [d < 0 ? 'right' : 'left']: '50%' }} />}
                      </div>
                    </td>
                  </ClickRow>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}>Totales</td>
                <td className="n">{cur.length}</td>
                <td className="n">{cmp ? fmt(Tp) : '–'}</td>
                <td className="n">{fmt(T)}</td>
                <td className="n">{cmp ? <Var a={T} b={Tp} /> : '–'}</td>
                <td className="n">{cmp ? <VarP a={T} b={Tp} /> : '–'}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
      <div className="two">
        <Card title="Saldo por banco (exposición)" sub={mesLargo(mes)}>
          <table>
            <thead>
              <tr>
                <th>Banco</th>
                <th className="n">Cuentas</th>
                <th className="n">Saldo</th>
                <th className="n">% total</th>
                <th style={{ minWidth: 120 }}>
                  <span className="sr">Barra</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {banks.map((b) => (
                <ClickRow key={b.ban} onOpen={() => goBase({ ban: b.ban, m1: mes, m2: mes })}>
                  <td>{b.ban}</td>
                  <td className="n">{b.n}</td>
                  <td className="n">
                    <b>{fmt(cv(b.s, mes))}</b>
                  </td>
                  <td className="n">{pct(b.s, totS)}</td>
                  <td>
                    <HBar value={b.s} max={maxB} />
                  </td>
                </ClickRow>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Totales</td>
                <td className="n">{cur.length}</td>
                <td className="n">{fmt(T)}</td>
                <td className="n">100 %</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </Card>
        <Card title="Ranking: 5 empresas con mayor saldo" sub="Concentración de la caja">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Empresa</th>
                <th className="n">Saldo</th>
                <th className="n">% total</th>
                <th className="n">% acumulado</th>
              </tr>
            </thead>
            <tbody>
              {top.map((e, i) => {
                acc += e.a
                return (
                  <tr key={e.k}>
                    <td>{i + 1}</td>
                    <td>{e.emp}</td>
                    <td className="n">
                      <b>{fmt(e.va)}</b>
                    </td>
                    <td className="n">{pct(e.a, totS)}</td>
                    <td className="n">{pct(acc, totS)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="mute" style={{ marginTop: 12, fontSize: 13.5 }}>
            Las {top.length} empresas con más saldo concentran el <b style={{ color: 'var(--ink)' }}>{pct(topSum, totS)}</b> de la caja; las otras {Math.max(0, conSaldo.length - top.length)} suman el {pct(totS - topSum, totS)}.
          </p>
        </Card>
      </div>
      <Card title={`Histórico por empresa (${mesCorto(rng[0])} a ${mesCorto(last)})`} sub="Clic en una empresa para ver sus cuentas">
        <div className="tbox">
          <table className="mx">
            <thead>
              <tr>
                <th>Empresa</th>
                {rng.map((m) => (
                  <th key={m} className={'n' + (m === mes ? ' msel' : '')}>
                    {mesCorto(m)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {mx.map(({ g, list }) => (
                <Fragment key={g}>
                  <tr className="grp">
                    <td>{g}s</td>
                    {rng.map((m) => (
                      <Fragment key={m}>{mcell(list.reduce((s, e) => s + (e.v[m] || 0), 0), m)}</Fragment>
                    ))}
                  </tr>
                  {list.map((e) => {
                    const op = open.has(e.k)
                    return (
                      <Fragment key={e.k}>
                        <ClickRow onOpen={() => setU({ ...u, open: op ? u.open.filter((x) => x !== e.k) : [...u.open, e.k] })} title={op ? 'Ocultar cuentas' : 'Ver cuentas'}>
                          <td>
                            <span className="tw" aria-hidden="true">
                              {op ? '−' : '+'}
                            </span>
                            {e.emp}
                          </td>
                          {rng.map((m) => (
                            <Fragment key={m}>{mcell(e.v[m], m)}</Fragment>
                          ))}
                        </ClickRow>
                        {op &&
                          [...e.acc.entries()].map(([ak, v]) => (
                            <tr className="sub" key={ak}>
                              <td>{ak}</td>
                              {rng.map((m) => (
                                <Fragment key={m}>{mcell(v[m], m)}</Fragment>
                              ))}
                            </tr>
                          ))}
                      </Fragment>
                    )
                  })}
                </Fragment>
              ))}
              <tr className="grp">
                <td>Total</td>
                {rng.map((m) => (
                  <Fragment key={m}>{mcell(sumMes(rows, m), m)}</Fragment>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Cuentas sin movimiento" sub={last3.length ? `Mismo saldo en ${mesCorto(last3[0])}, ${mesCorto(last3[1])} y ${mesCorto(last3[2])}` : 'Se necesitan al menos 3 meses'}>
        {still.length ? (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>RUT</th>
                    <th>Empresa</th>
                    <th>Entidad financiera</th>
                    <th>Cuenta corriente</th>
                    <th className="n">Saldo {mesCorto(mes)}</th>
                    <th className="n">Meses seguidos con este saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {still.map(({ r, n }) => (
                    <tr key={r.rut + r.ent + r.cta}>
                      <td>{r.rut}</td>
                      <td>{r.emp}</td>
                      <td>{r.ent}</td>
                      <td>{r.cta}</td>
                      <td className="n">{fmt(cv(r.saldo, mes))}</td>
                      <td className="n">{n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mute" style={{ marginTop: 12, fontSize: 13.5 }}>
              Cerrar cuentas inactivas ahorra comisiones de mantención.
            </p>
          </>
        ) : (
          <p className="mute">No hay cuentas con el mismo saldo en los últimos 3 meses.</p>
        )}
      </Card>
    </div>
  )
}
