import { useMemo, useState } from 'react'
import { Bar, Card, ClickRow, Field, Kpi, Kpis, Legend, Select, StackBar } from '../../components/ui'
import { projInfo, projName } from '../../config/proyectos'
import { dec2, fecha, int, money, uniq } from '../../lib/format'
import { usePersisted } from '../../lib/store'
import type { ReportProps } from '../types'
import { groupTotals, totals, withState, type FcTot } from './calc'
import type { FcRow } from './parser'

const C_COB = '#00327A'
const C_PV = '#9DB6E3'
const C_VEN = '#C2410C'
const C_PAR = '#E39B4F'
const pc = (a: number, b: number) => (b ? ((a / b) * 100).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' %' : '–')
const ufs = (v: number) => 'UF ' + dec2(v)

function Logo({ src, name }: { src?: string; name: string }) {
  const [ok, setOk] = useState(!!src)
  return <div className="plogo">{ok ? <img src={src} alt={'Logo ' + name} onError={() => setOk(false)} /> : <b>{name}</b>}</div>
}

export function FacturacionReport({ data, goBase }: ReportProps<FcRow>) {
  const corte = data.meta.corte
  const [u, setU] = usePersisted('inf:facturacion', { pr: '', em: '' })
  const all = useMemo(() => withState(data.rows, corte), [data.rows, corte])
  const rows = useMemo(() => all.filter((r) => (!u.pr || r.pr === u.pr) && (!u.em || r.em === u.em)), [all, u.pr, u.em])
  const T = useMemo(() => totals(rows), [rows])
  const byPr = useMemo(() => groupTotals(rows, (r) => String(r.pr)), [rows])
  const byPa = useMemo(() => groupTotals(rows, (r) => String(r.tc || 'Sin partida')), [rows])
  const maxC = Math.max(1, ...byPa.map((o) => o.c))
  const hasPar = T.ot > 0.005
  const ST: Array<[keyof FcTot, string, string, string]> = [
    ['cb', 'Cobrado', C_COB, 'Cobrado'],
    ['pv', 'Por cobrar por vencer', C_PV, 'Por cobrar por vencer'],
    ['ve', 'Por cobrar vencido', C_VEN, 'Por cobrar vencida'],
    ...(hasPar ? ([['ot', 'Cobrado parcial', C_PAR, '']] as Array<[keyof FcTot, string, string, string]>) : []),
  ]
  const saldo = (o: FcTot) => o.c - o.cb
  const segs = (o: FcTot) => ST.map(([k, l, c]) => ({ v: o[k], color: c, title: `${l}: ${ufs(o[k])}`, text: pc(o[k], o.c), dark: k === 'pv' }))
  const worst = [...byPr].sort((a, b) => b.ve / (b.c || 1) - a.ve / (a.c || 1))[0]
  const topVen = [...byPa].sort((a, b) => b.ve - a.ve)[0]
  const maxPr = Math.max(1, ...byPr.map((p) => p.c))
  const base = (f: Record<string, string>) => goBase({ pr: u.pr, em: u.em, ...f })

  return (
    <div className="wrap">
      <Bar>
        <Field label="Proyecto" flex="0 1 220px">
          <Select value={u.pr} onChange={(pr) => setU({ ...u, pr })} options={uniq(all.map((r) => String(r.pr))).map((p) => [p, projName(p)])} />
        </Field>
        <Field label="Empresa gestora" flex="0 1 220px">
          <Select value={u.em} onChange={(em) => setU({ ...u, em })} options={uniq(all.map((r) => String(r.em))).map((e) => [e, e])} all="Todas" />
        </Field>
        <p className="mute" style={{ flex: '1 1 260px', marginBottom: 10, fontSize: 13 }}>
          Vencido calculado al corte {fecha(corte)}. Montos calculados desde la Base.
        </p>
      </Bar>
      <Kpis compact>
        <Kpi label="Contrato total (UF)" value={dec2(T.c)} sub={int(T.n) + ' cuotas'} />
        <Kpi label="Cobrado (UF)" value={dec2(T.cb)} sub={money(T.cb$)} />
        <Kpi label="Por cobrar vencido (UF)" value={dec2(T.ve)} tone="warn" sub={money(T.ve$)} />
        <Kpi label="Notas de venta (UF)" value={dec2(T.nv)} sub={money(T.nv$)} />
        <Kpi label="Facturado (UF)" value={dec2(T.fa)} sub={money(T.fa$)} />
        <Kpi label="% cobrado / contrato" value={pc(T.cb, T.c)} sub={'Saldo no cobrado ' + ufs(Math.max(0, saldo(T)))} />
      </Kpis>
      <div className="projs">
        {byPr.map((x) => {
          const i = projInfo(x.k)
          return (
            <section className="card proj" key={x.k}>
              <Logo src={i?.logo} name={projName(x.k)} />
              <div className="pinfo">
                <h3>{projName(x.k)}</h3>
                {i ? (
                  <>
                    <span>{[i.ubicacion, i.estado].filter(Boolean).join(' · ')}</span>
                    <span>{i.descripcion}</span>
                  </>
                ) : (
                  <span>Ficha pendiente (agregar en src/config/proyectos.ts)</span>
                )}
                <div className="pbar" role="img" aria-label={`Avance: ${pc(x.cb, x.c)} cobrado, ${pc(x.ve, x.c)} vencido`}>
                  <div style={{ width: (x.cb / (x.c || 1)) * 100 + '%', background: 'var(--acc)' }} />
                  <div style={{ width: (x.ve / (x.c || 1)) * 100 + '%', background: 'var(--warn)' }} />
                </div>
                <small>
                  {pc(x.cb, x.c)} cobrado · {pc(x.ve, x.c)} vencido · contrato {ufs(x.c)}
                </small>
              </div>
            </section>
          )
        })}
      </div>
      <Card title="Resumen por proyecto" sub="Montos en UF y $ · clic para ver las cuotas">
        <div className="scroll">
          <table style={{ minWidth: 1600 }}>
            <thead>
              <tr>
                {['Proyecto', 'Contrato UF', 'Cobrado UF', '% Cobrado', 'Vencido UF', '% Vencido', 'Notas venta UF', 'Facturado UF', 'Saldo no cobrado UF', 'Cobrado $', 'Vencido $', 'Notas venta $', 'Facturado $'].map((h, i) => (
                  <th key={h} className={i ? 'n' : ''}>
                    {h}
                  </th>
                ))}
                <th>Estado</th>
                <th>Ubicación</th>
                <th>Tipo proyecto</th>
              </tr>
            </thead>
            <tbody>
              {byPr.map((x) => {
                const i = projInfo(x.k)
                return (
                  <ClickRow key={x.k} onOpen={() => base({ pr: x.k })}>
                    <td>
                      <b>{projName(x.k)}</b>
                    </td>
                    <td className="n">{dec2(x.c)}</td>
                    <td className="n">{dec2(x.cb)}</td>
                    <td className="n">{pc(x.cb, x.c)}</td>
                    <td className="n ng">{dec2(x.ve)}</td>
                    <td className="n">{pc(x.ve, x.c)}</td>
                    <td className="n">{dec2(x.nv)}</td>
                    <td className="n">{dec2(x.fa)}</td>
                    <td className="n">{dec2(Math.max(0, saldo(x)))}</td>
                    <td className="n">{money(x.cb$)}</td>
                    <td className="n">{money(x.ve$)}</td>
                    <td className="n">{money(x.nv$)}</td>
                    <td className="n">{money(x.fa$)}</td>
                    <td>{i?.estado || ''}</td>
                    <td>{i?.ubicacion || ''}</td>
                    <td>{i?.tipo || ''}</td>
                  </ClickRow>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="n">{dec2(T.c)}</td>
                <td className="n">{dec2(T.cb)}</td>
                <td className="n">{pc(T.cb, T.c)}</td>
                <td className="n">{dec2(T.ve)}</td>
                <td className="n">{pc(T.ve, T.c)}</td>
                <td className="n">{dec2(T.nv)}</td>
                <td className="n">{dec2(T.fa)}</td>
                <td className="n">{dec2(Math.max(0, saldo(T)))}</td>
                <td className="n">{money(T.cb$)}</td>
                <td className="n">{money(T.ve$)}</td>
                <td className="n">{money(T.nv$)}</td>
                <td className="n">{money(T.fa$)}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
      <Card title="Contrato vs cobrado por proyecto (UF)">
        <div className="hbars" role="img" aria-label="Contrato y cobrado por proyecto en UF">
          {byPr.map((x) => (
            <div className="hrow" key={x.k}>
              <div className="hl">{projName(x.k)}</div>
              <div className="hv">
                <div className="hbar">
                  <div style={{ width: (x.c / maxPr) * 100 + '%', background: 'var(--trkb)' }} />
                  <span>{ufs(x.c)}</span>
                </div>
                <div className="hbar">
                  <div style={{ width: (x.cb / maxPr) * 100 + '%', background: 'var(--acc)' }} />
                  <span>{ufs(x.cb)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        <Legend items={[{ color: 'var(--trkb)', label: 'Contrato UF' }, { color: 'var(--acc)', label: 'Cobrado UF' }]} />
      </Card>
      <Card title="Cobranza por partida (UF)" sub="Partida = tipo de contrato · clic para ver las cuotas">
        <div className="split">
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Partida</th>
                  <th className="n">Contrato</th>
                  <th className="n">Cobrado</th>
                  <th className="n">Saldo sin cobrar</th>
                  <th className="n">% cobrado</th>
                </tr>
              </thead>
              <tbody>
                {byPa.map((o) => (
                  <ClickRow key={o.k} onOpen={() => base({ tc: o.k })}>
                    <td>{o.k}</td>
                    <td className="n">{dec2(o.c)}</td>
                    <td className="n">
                      <b>{dec2(o.cb)}</b>
                    </td>
                    <td className="n">{dec2(Math.max(0, saldo(o)))}</td>
                    <td className="n">{pc(o.cb, o.c)}</td>
                  </ClickRow>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="n">{dec2(T.c)}</td>
                  <td className="n">{dec2(T.cb)}</td>
                  <td className="n">{dec2(Math.max(0, saldo(T)))}</td>
                  <td className="n">{pc(T.cb, T.c)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div>
            <h3 className="sub">Avance de cobro sobre el contrato</h3>
            <div className="prog">
              {byPa.map((o) => (
                <div key={o.k}>
                  <div className="pl">
                    <b>{o.k}</b>
                    <span>{pc(o.cb, o.c)}</span>
                  </div>
                  <div className="pt" style={{ width: (o.c / maxC) * 100 + '%' }} role="img" aria-label={`${o.k}: ${pc(o.cb, o.c)} cobrado`}>
                    <div style={{ width: (o.c ? (o.cb / o.c) * 100 : 0) + '%' }} />
                  </div>
                  <div className="pv2">
                    {ufs(o.cb)} cobrado de {ufs(o.c)} contrato
                  </div>
                </div>
              ))}
            </div>
            <Legend items={[{ color: 'var(--acc)', label: 'Cobrado' }, { color: 'var(--trk)', label: 'Total del contrato (largo proporcional al mayor)' }]} />
          </div>
        </div>
      </Card>
      <Card title="Estado de pago por partida (UF)" sub={'Al corte ' + fecha(corte) + ' · clic para ver las cuotas'}>
        <div className="stt">
          {ST.map(([k, l, c, ep]) => (
            <button key={k} type="button" className="sttb" onClick={() => base(ep ? { ep } : { es: 'Cobrado parcial' })}>
              <i style={{ background: c }} />
              <span>{l}</span>
              <b>{ufs(T[k])}</b>
              <small>{pc(T[k], T.c)} del contrato</small>
            </button>
          ))}
          <div className="sttb tot">
            <span>Saldo por cobrar</span>
            <b>{ufs(T.pv + T.ve + T.ot)}</b>
            <small>{pc(T.pv + T.ve + T.ot, T.c)} del contrato</small>
          </div>
        </div>
        <StackBar big label="Estado de pago del contrato total" segments={segs(T)} />
        <div className="scroll" style={{ marginTop: 18 }}>
          <table className="cmp">
            <thead>
              <tr>
                <th>Partida</th>
                {ST.map(([k, l]) => (
                  <th key={k} className="n">
                    {l}
                  </th>
                ))}
                <th className="n">Saldo por cobrar</th>
                <th className="n">Total contrato</th>
                <th className="dist">Distribución (% del contrato de la partida)</th>
              </tr>
            </thead>
            <tbody>
              {byPa.map((o) => (
                <ClickRow key={o.k} onOpen={() => base({ tc: o.k })}>
                  <td>{o.k}</td>
                  {ST.map(([k]) => (
                    <td key={k} className={'n' + (k === 've' && o.ve ? ' ng' : '')}>
                      {o[k] ? dec2(o[k]) : '–'}
                    </td>
                  ))}
                  <td className="n">
                    <b>{dec2(o.pv + o.ve + o.ot)}</b>
                  </td>
                  <td className="n">{dec2(o.c)}</td>
                  <td className="dist">
                    <StackBar label={'Distribución ' + o.k} segments={segs(o)} />
                  </td>
                </ClickRow>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                {ST.map(([k]) => (
                  <td key={k} className="n">
                    {dec2(T[k])}
                  </td>
                ))}
                <td className="n">{dec2(T.pv + T.ve + T.ot)}</td>
                <td className="n">{dec2(T.c)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        <Legend items={[...ST.map(([, l, c]) => ({ color: c, label: l })), { label: 'Cada barra suma el 100 % del contrato de su partida' }]} />
      </Card>
      <Card title="Lectura ejecutiva" sub="Calculada con los datos cargados">
        <ul className="exec">
          <li>
            Se ha cobrado <b>{ufs(T.cb)}</b> de un contrato total de {ufs(T.c)} (<b>{pc(T.cb, T.c)}</b>); quedan {ufs(Math.max(0, saldo(T)))} por cobrar, de los cuales {ufs(T.pv)} aún no vencen.
          </li>
          <li>
            El vencido por cobrar suma <b>{ufs(T.ve)}</b> ({money(T.ve$)}).
            {worst && worst.ve > 0 && (
              <>
                {' '}
                {projName(worst.k)} tiene el mayor vencido relativo: {pc(worst.ve, worst.c)} de su contrato.
              </>
            )}
          </li>
          {topVen && topVen.ve > 0 && (
            <li>
              La partida con más vencido es <b>{topVen.k}</b>, con {ufs(topVen.ve)} ({pc(topVen.ve, T.ve)} del vencido).
            </li>
          )}
          <li>
            Se han emitido notas de venta por {ufs(T.nv)} y facturas por {ufs(T.fa)}
            {T.nvsf > 0.005 ? (
              <>
                ; hay <b>{ufs(T.nvsf)}</b> en cuotas con nota de venta aún sin factura.
              </>
            ) : (
              '.'
            )}
          </li>
        </ul>
      </Card>
    </div>
  )
}
