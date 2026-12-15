import { useMemo } from 'react'
import { Bar, Card, ClickRow, Field, HBar, Kpi, Kpis, Legend, Seg, Select } from '../../components/ui'
import { fecha, inRange, int, MES, money, pct, uf as ufFmt, uniq } from '../../lib/format'
import { usePersisted } from '../../lib/store'
import type { ReportProps } from '../types'
import { agrupar, rangoPeriodo, totales, valor, type Moneda, type Periodo } from './calc'
import { estadoGrupo, type PagoRow } from './parser'

const estCls = (e: string) => (e === 'PAGADO' ? 'ok' : e === 'PENDIENTE' ? 'pend' : 'oth')

export function PagosReport({ data, goBase }: ReportProps<PagoRow>) {
  const corte = data.meta.corte
  const all = data.rows
  const [u, setU] = usePersisted('inf:pagos', { emp: '', fir: '', per: 'todo' as Periodo, d1: '', d2: '', cur: 'clp' as Moneda })
  const fmt = (v: number) => (u.cur === 'uf' ? ufFmt(v) : money(v))
  const emps = useMemo(() => agrupar(all, 'clp', (r) => r.remp, (r) => r.emp).sort((a, b) => a.name.localeCompare(b.name, 'es')), [all])
  const firmas = useMemo(() => uniq(all.map((r) => r.fir)), [all])
  const rows = useMemo(() => all.filter((r) => (!u.emp || r.remp === u.emp) && (!u.fir || r.fir === u.fir) && inRange(r.fp, u.d1, u.d2)), [all, u.emp, u.fir, u.d1, u.d2])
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
  const P: Array<[Periodo, string]> = [
    ['todo', 'Todo'],
    ['ano', 'Año ' + corte.slice(0, 4)],
    ['12m', 'Últimos 12 meses'],
    ['mes', MES[+corte.slice(5, 7) - 1] + ' ' + corte.slice(0, 4)],
  ]
  const base = (x: Record<string, string>) => goBase({ remp: u.emp, fir: u.fir, d1: u.d1, d2: u.d2, ...x })

  return (
    <div className="wrap">
      <Bar>
        <Field label="Empresa" flex="1 1 280px">
          <Select value={u.emp} onChange={(emp) => setU({ ...u, emp })} options={emps.map((e) => [e.k, e.name + ' · ' + e.k])} all="Todas las empresas" />
        </Field>
        <Field label="Firmas" flex="0 1 150px">
          <Select value={u.fir} onChange={(fir) => setU({ ...u, fir })} options={firmas.map((f) => [f, f])} all="Todas" />
        </Field>
        <Field label="Período">
          <Seg
            label="Período"
            value={u.per}
            options={P}
            onChange={(per) => {
              const [d1, d2] = rangoPeriodo(per, corte)
              setU({ ...u, per, d1, d2 })
            }}
          />
        </Field>
        <Field label="Desde" flex="0 1 160px">
          <input type="date" value={u.d1} onChange={(e) => setU({ ...u, d1: e.target.value, per: '' })} />
        </Field>
        <Field label="Hasta" flex="0 1 160px">
          <input type="date" value={u.d2} onChange={(e) => setU({ ...u, d2: e.target.value, per: '' })} />
        </Field>
        <Field label="Moneda">
          <Seg label="Moneda" value={u.cur} onChange={(cur) => setU({ ...u, cur })} options={[['clp', '$'], ['uf', 'UF']]} />
        </Field>
      </Bar>
      <Kpis>
        <Kpi label="Obligaciones pagadas" value={fmt(tot.pag)} sub={int(nPag) + ' pagos' + (u.cur === 'clp' ? ' · ' + ufFmt(ufPag) : '')} />
        <Kpi label="Pendiente de pago" value={fmt(tot.pen)} tone="warn" sub={int(nPen) + ' obligaciones'} />
        <Kpi label="Empresas con pagos" value={int(byEmp.length)} sub={int(nBenef) + ' beneficiarios'} />
        <Kpi label="Mayor glosa" tone="small" value={top ? top.name : '–'} sub={top ? fmt(top.t) + ' · ' + pct(top.t, tot.t) : ''} />
      </Kpis>
      <div className="two">
        <Card title="Pagos por mes" sub="Pagado y pendiente según fecha de pago">
          {byMes.length ? (
            <div className="months" role="img" aria-label="Pagos por mes, columnas apiladas pagado y pendiente">
              {byMes.map((a) => (
                <div className="mo" key={a.k} title={`${MES[+a.k.slice(5) - 1]} ${a.k.slice(0, 4)} · pagado ${fmt(a.pag + a.otr)} · pendiente ${fmt(a.pen)}`}>
                  <div className="col">
                    <div style={{ height: (Math.max(0, a.pen) / maxM) * 100 + '%', background: 'var(--warn)' }} />
                    <div style={{ height: (Math.max(0, a.pag + a.otr) / maxM) * 100 + '%', background: 'var(--acc)' }} />
                  </div>
                  <span>
                    {MES[+a.k.slice(5) - 1]}
                    <br />
                    {a.k.slice(2, 4)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mute">Sin pagos en el período.</p>
          )}
          <Legend items={[{ color: 'var(--acc)', label: 'Pagado' + (tot.otr ? ' y otros' : '') }, { color: 'var(--warn)', label: 'Pendiente' }]} />
        </Card>
        <Card title="Por estado" sub="Clic para ver el detalle">
          <table>
            <thead>
              <tr>
                <th>Estado</th>
                <th className="n">N°</th>
                <th className="n">Monto</th>
                <th className="n">%</th>
              </tr>
            </thead>
            <tbody>
              {byEst.map((a) => (
                <ClickRow key={a.k} onOpen={() => base({ est: a.k })}>
                  <td>
                    <span className={'st ' + estCls(a.k)}>{a.k}</span>
                    {estadoGrupo(a.k) === 'OTROS' && <small className="mute"> · otros estados</small>}
                  </td>
                  <td className="n">{int(a.n)}</td>
                  <td className="n">
                    <b>{fmt(a.t)}</b>
                  </td>
                  <td className="n">{pct(a.t, tot.t)}</td>
                </ClickRow>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="n">{int(tot.n)}</td>
                <td className="n">{fmt(tot.t)}</td>
                <td className="n">100 %</td>
              </tr>
            </tfoot>
          </table>
        </Card>
      </div>
      <Card title="Obligaciones por empresa" sub={byEmp.length + ' empresas · clic para ver pagos'}>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Empresa</th>
                <th>RUT</th>
                <th className="n">N°</th>
                <th className="n">Pagado</th>
                <th className="n">Pendiente</th>
                {tot.otr ? <th className="n">Otros estados</th> : null}
                <th className="n">Total</th>
              </tr>
            </thead>
            <tbody>
              {byEmp.map((a) => (
                <ClickRow key={a.k} onOpen={() => base({ remp: a.k })}>
                  <td>{a.name}</td>
                  <td className="nowrap">{a.k}</td>
                  <td className="n">{int(a.n)}</td>
                  <td className="n">{fmt(a.pag)}</td>
                  <td className={'n' + (a.pen ? ' warn b' : '')}>{a.pen ? fmt(a.pen) : '–'}</td>
                  {tot.otr ? <td className="n">{a.otr ? fmt(a.otr) : '–'}</td> : null}
                  <td className="n">
                    <b>{fmt(a.t)}</b>
                  </td>
                </ClickRow>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}>Total</td>
                <td className="n">{int(tot.n)}</td>
                <td className="n">{fmt(tot.pag)}</td>
                <td className="n">{fmt(tot.pen)}</td>
                {tot.otr ? <td className="n">{fmt(tot.otr)}</td> : null}
                <td className="n">{fmt(tot.t)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
      <Card title="Obligaciones por glosa" sub={byGl.length + ' glosas · clic para ver pagos'}>
        <div className="tbox">
          <table>
            <thead>
              <tr>
                <th>Glosa</th>
                <th className="n">N°</th>
                <th className="n">Pagado</th>
                <th className="n">Pendiente</th>
                <th className="n">Total</th>
                <th style={{ minWidth: 180 }}>% del total</th>
              </tr>
            </thead>
            <tbody>
              {byGl.map((a) => (
                <ClickRow key={a.k} onOpen={() => base({ glosa: a.k })}>
                  <td>{a.name}</td>
                  <td className="n">{int(a.n)}</td>
                  <td className="n">{fmt(a.pag)}</td>
                  <td className={'n' + (a.pen ? ' warn b' : '')}>{a.pen ? fmt(a.pen) : '–'}</td>
                  <td className="n">
                    <b>{fmt(a.t)}</b>
                  </td>
                  <td>
                    <HBar value={a.t} max={glMax} text={pct(a.t, tot.t)} />
                  </td>
                </ClickRow>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Pendientes de pago" sub={int(pend.length) + ' obligaciones · ' + fmt(tot.pen) + ' · en naranjo, fecha anterior al corte'}>
        {pend.length ? (
          <div className="tbox">
            <table style={{ minWidth: 980 }}>
              <thead>
                <tr>
                  <th>Fecha pago</th>
                  <th>Empresa</th>
                  <th>Proveedor</th>
                  <th>Glosa</th>
                  <th className="n">Monto</th>
                  <th>Comentario</th>
                </tr>
              </thead>
              <tbody>
                {pend.map((r, i) => (
                  <tr key={i}>
                    <td className={'n' + (r.fp && r.fp < corte ? ' warn b' : '')}>{fecha(r.fp)}</td>
                    <td>{r.emp}</td>
                    <td>{r.prov}</td>
                    <td>{r.glosa}</td>
                    <td className="n">
                      <b>{fmt(valor(r, u.cur))}</b>
                    </td>
                    <td>{r.com}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mute">No hay pagos pendientes en este filtro.</p>
        )}
      </Card>
    </div>
  )
}
