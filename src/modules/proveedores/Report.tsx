import { useMemo } from 'react'
import { Bar, Card, ClickRow, EmptyRow, Field, Kpi, Kpis, Legend, Seg, Select, StackBar } from '../../components/ui'
import { fecha, int, money, pct, uniq } from '../../lib/format'
import { usePersisted } from '../../lib/store'
import type { ReportProps } from '../types'
import { agrupar, deudaVencida, totales, TRAMOS, type AgingAgg, type AgingBase } from './calc'
import type { ProvRow } from './parser'

const cells = (a: AgingAgg) => (
  <>
    {TRAMOS.map((t) => (
      <td key={t.k} className="n">
        {a[t.k] ? money(a[t.k]) : '–'}
      </td>
    ))}
    <td className="n">
      <b>{money(a.t)}</b>
    </td>
  </>
)
const heads = (
  <>
    {TRAMOS.map((t) => (
      <th key={t.k} className="n">
        {t.label}
      </th>
    ))}
    <th className="n">Total</th>
  </>
)

export function ProveedoresReport({ data, goBase }: ReportProps<ProvRow>) {
  const corte = data.meta.corte
  const [u, setU] = usePersisted('inf:proveedores', { emp: '', base: 'venc' as AgingBase, q: '' })
  const all = data.rows
  const emps = useMemo(() => uniq(all.map((r) => r.emp)), [all])
  const rows = useMemo(() => all.filter((r) => !u.emp || r.emp === u.emp), [all, u.emp])
  const tot = useMemo(() => totales(rows, corte, u.base), [rows, corte, u.base])
  const vencida = useMemo(() => deudaVencida(rows, corte), [rows, corte])
  const byEmp = useMemo(() => agrupar(rows, corte, u.base, (r) => r.emp, (r) => r.emp), [rows, corte, u.base])
  const byProv = useMemo(() => {
    const q = u.q.toLowerCase().replace(/\./g, '').trim()
    return agrupar(rows, corte, u.base, (r) => r.rut, (r) => r.prov).filter((a) => !q || a.name.toLowerCase().includes(q) || a.rut.replace(/\./g, '').toLowerCase().includes(q))
  }, [rows, corte, u.base, u.q])
  const nProv = new Set(rows.map((r) => r.rut)).size

  return (
    <div className="wrap">
      <Bar>
        <Field label="Empresa" flex="1 1 280px">
          <Select value={u.emp} onChange={(emp) => setU({ ...u, emp })} options={emps.map((e) => [e, e])} all="Todas las empresas" />
        </Field>
        <Field label="Antigüedad calculada desde">
          <Seg label="Antigüedad calculada desde" value={u.base} onChange={(base) => setU({ ...u, base })} options={[['venc', 'Vencimiento'], ['emi', 'Emisión']]} />
        </Field>
      </Bar>
      <Kpis>
        <Kpi label="Deuda total con proveedores" value={money(tot.t)} sub={int(tot.n) + ' documentos'} />
        <Kpi label="Deuda vencida" value={money(vencida)} sub={pct(vencida, tot.t) + ' del total'} />
        <Kpi label="Más de 90 días" value={money(tot.b90p)} tone="warn" sub={pct(tot.b90p, tot.t) + ' del total'} />
        <Kpi label="Proveedores con saldo" value={int(nProv)} sub={'en ' + int(byEmp.length) + ' empresas'} />
      </Kpis>
      <Card title={'Saldo por tramo de ' + (u.base === 'venc' ? 'vencimiento' : 'antigüedad desde emisión')} sub={'Días al corte ' + fecha(corte)}>
        <StackBar big label="Distribución de la deuda por tramo" segments={TRAMOS.map((t) => ({ v: tot[t.k], color: t.color, title: t.label + ': ' + money(tot[t.k]) }))} />
        <Legend items={TRAMOS.map((t) => ({ color: t.color, label: t.label, value: money(tot[t.k]), sub: pct(tot[t.k], tot.t) }))} />
      </Card>
      <Card title="Saldo de la deuda por empresa" sub={byEmp.length + ' empresas · clic para ver documentos'}>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Empresa</th>
                <th className="n">Docs</th>
                {heads}
              </tr>
            </thead>
            <tbody>
              {byEmp.map((a) => (
                <ClickRow key={a.k} onOpen={() => goBase({ emp: a.k })}>
                  <td>{a.name}</td>
                  <td className="n">{a.n}</td>
                  {cells(a)}
                </ClickRow>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="n">{tot.n}</td>
                {cells(tot)}
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
      <Card title="Saldo de la deuda por proveedor" sub="Clic en un proveedor para ver sus documentos">
        <Bar>
          <Field label="Buscar proveedor o RUT" flex="1 1 280px">
            <input type="search" value={u.q} onChange={(e) => setU({ ...u, q: e.target.value })} placeholder="Ej: Arquitectos o 76016153" />
          </Field>
        </Bar>
        <div className="tbox" style={{ marginTop: 12 }}>
          <table>
            <thead>
              <tr>
                <th>RUT</th>
                <th>Proveedor</th>
                <th className="n">Docs</th>
                {heads}
              </tr>
            </thead>
            <tbody>
              {byProv.length ? (
                byProv.map((a) => (
                  <ClickRow key={a.k} onOpen={() => goBase({ rut: a.rut, emp: u.emp })}>
                    <td className="nowrap">{a.rut}</td>
                    <td>{a.name}</td>
                    <td className="n">{a.n}</td>
                    {cells(a)}
                  </ClickRow>
                ))
              ) : (
                <EmptyRow cols={9} text="Ningún proveedor coincide con la búsqueda" />
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
