import { Fragment, useMemo } from 'react'
import { Bar, Card, ClickRow, EmptyRow, Field, Kpi, Kpis, Seg, Select } from '../../components/ui'
import { int, money, uniq } from '../../lib/format'
import { usePersisted } from '../../lib/store'
import type { ReportProps } from '../types'
import { pivot, type Vals } from './calc'
import { CR_CODES, type CrRow } from './parser'

const Money = ({ v, bold }: { v: number; bold?: boolean }) => {
  if (!v || Math.abs(v) < 0.5) return null
  const s = <span className={v < 0 ? 'ng' : ''}>{money(v)}</span>
  return bold ? <b>{s}</b> : s
}
const cells = (v: Vals, bold?: boolean) => (
  <>
    {CR_CODES.map((a) => (
      <td key={a} className="n">
        <Money v={v[a]} bold={bold} />
      </td>
    ))}
    <td className="n">
      <b>{Math.abs(v.t) >= 0.5 ? <span className={v.t < 0 ? 'ng' : ''}>{money(v.t)}</span> : '$0'}</b>
    </td>
  </>
)

export function CuentasRelacionadasReport({ data, goBase }: ReportProps<CrRow>) {
  const all = data.rows
  const [u, setU] = usePersisted('inf:cr', { un: '', q: '', by: 'un' as 'un' | 'cp', order: 'az' as 'az' | 'neto', hide0: true, closed: [] as string[] })
  const uns = useMemo(() => uniq(all.map((r) => r.un)), [all])
  const rows = useMemo(() => {
    const q = u.q.toLowerCase().trim()
    const qr = q.replace(/[.\s]/g, '')
    return all.filter((r) => (!u.un || r.un === u.un) && (!q || r.cp.toLowerCase().includes(q) || r.rut.replace(/\./g, '').toLowerCase().includes(qr)))
  }, [all, u.un, u.q])
  const { groups, total } = useMemo(() => pivot(rows, u.by, { hideZero: u.hide0, order: u.order }), [rows, u.by, u.hide0, u.order])
  const closed = new Set(u.closed)
  const nRel = groups.reduce((s, g) => s + g.ch.length, 0)
  const toggle = (k: string) => setU({ ...u, closed: closed.has(k) ? u.closed.filter((x) => x !== k) : [...u.closed, k] })
  const byUN = u.by === 'un'

  return (
    <div className="wrap">
      <Bar>
        <Field label="U. de Negocio" flex="1 1 260px">
          <Select value={u.un} onChange={(un) => setU({ ...u, un })} options={uns.map((x) => [x, x])} all="Todas" />
        </Field>
        <Field label="Buscar ClienteProveedor o RUT" flex="1 1 240px">
          <input type="search" value={u.q} onChange={(e) => setU({ ...u, q: e.target.value })} placeholder="Ej: Cumbres o 76754384" />
        </Field>
        <Field label="Agrupar por">
          <Seg label="Agrupar por" value={u.by} onChange={(by) => setU({ ...u, by, closed: [] })} options={[['un', 'U. de Negocio'], ['cp', 'ClienteProveedor']]} />
        </Field>
        <Field label="Ordenar">
          <Seg label="Ordenar" value={u.order} onChange={(order) => setU({ ...u, order })} options={[['az', 'A–Z'], ['neto', 'Saldo neto']]} />
        </Field>
      </Bar>
      <Kpis>
        <Kpi label="Por cobrar 110712" value={money(total['110712'])} sub="Cuentas por cobrar en $" />
        <Kpi label="Por pagar 210502" value={money(total['210502'])} tone={total['210502'] < 0 ? 'neg' : undefined} sub="Cuentas por pagar en $" />
        <Kpi label="Por pagar 210503" value={money(total['210503'])} tone={total['210503'] < 0 ? 'neg' : undefined} sub="Cuentas por pagar en UF (saldo en $)" />
        <Kpi label="Posición neta" value={money(total.t)} tone={total.t < 0 ? 'neg' : undefined} sub={`${int(groups.length)} grupos · ${int(nRel)} relaciones`} />
      </Kpis>
      <Card title="Deuda EERR CLP · suma de saldo" sub="U. de Negocio: a quien le deben · ClienteProveedor: quien debe · negativo = por pagar (naranjo)">
        <div className="bar" style={{ marginBottom: 12, alignItems: 'center' }}>
          <button className="btn" type="button" onClick={() => setU({ ...u, closed: [] })}>
            Expandir todo
          </button>
          <button className="btn" type="button" onClick={() => setU({ ...u, closed: groups.map((g) => g.k) })}>
            Contraer todo
          </button>
          <label className="field check">
            <input type="checkbox" checked={u.hide0} onChange={(e) => setU({ ...u, hide0: e.target.checked })} /> Ocultar saldos en cero
          </label>
        </div>
        <div className="scroll">
          <table className="pv" style={{ minWidth: 820 }}>
            <thead>
              <tr>
                <th rowSpan={2}>{byUN ? 'U. de Negocio / ClienteProveedor' : 'ClienteProveedor / U. de Negocio'}</th>
                <th className="n h1">Por cobrar EERR</th>
                <th className="h1" colSpan={2} style={{ textAlign: 'center' }}>
                  Por pagar EERR
                </th>
                <th rowSpan={2} className="n">
                  Total general
                </th>
              </tr>
              <tr>
                <th className="n">110712</th>
                <th className="n">210502</th>
                <th className="n">210503</th>
              </tr>
            </thead>
            <tbody>
              {groups.length ? (
                groups.map((g) => {
                  const open = !closed.has(g.k)
                  return (
                    <Fragment key={g.k}>
                      <tr className="grp">
                        <td>
                          <button className="tg" type="button" aria-expanded={open} aria-label={(open ? 'Contraer ' : 'Expandir ') + g.k} onClick={() => toggle(g.k)}>
                            {open ? '−' : '+'}
                          </button>
                          {g.k} <small>{g.ch.length}</small>
                        </td>
                        {cells(g.v, true)}
                      </tr>
                      {open &&
                        g.ch.map((c) => (
                          <ClickRow key={c.k} className="ch" title="Ver documentos" onOpen={() => goBase(byUN ? { un: g.k, cp: c.k } : { un: c.k, cp: g.k })}>
                            <td>
                              {c.k}
                              {c.rut && <small>{c.rut}</small>}
                            </td>
                            {cells(c.v)}
                          </ClickRow>
                        ))}
                    </Fragment>
                  )
                })
              ) : (
                <EmptyRow cols={5} text="Sin saldos para estos filtros" />
              )}
            </tbody>
            <tfoot>
              <tr>
                <td>Total general</td>
                {cells(total)}
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  )
}
