import { contains, dec2, fecha, inRange, int, money, rutContains, uf, uniq } from '../../lib/format'
import type { ModuleDef } from '../types'
import { agrupar } from './calc'
import { parsePagos, type PagoRow } from './parser'
import { PagosReport } from './Report'

const opts = (vals: string[]): Array<[string, string]> => vals.map((v) => [v, v])
const estCls = (e: string) => (e === 'PAGADO' ? 'ok' : e === 'PENDIENTE' ? 'pend' : 'oth')

export const pagos: ModuleDef<PagoRow> = {
  id: 'pagos',
  label: 'Pagos',
  section: 'TESORERÍA',
  hint: 'Sube la planilla de Registro de Pagos (Registro_Pagos_*.xlsx, hoja “Informe Pago”).',
  upload: 'single',
  parse: (wb) => parsePagos(wb),
  Report: PagosReport,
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
      { type: 'select', name: 'glosa', label: 'Glosa', flex: '1 1 220px', options: (rows) => opts(uniq(rows.map((r) => r.glosa))) },
      { type: 'select', name: 'est', label: 'Estado', flex: '0 1 150px', options: (rows) => opts(uniq(rows.map((r) => r.est))) },
      { type: 'select', name: 'fir', label: 'Firmas', flex: '0 1 130px', options: (rows) => opts(uniq(rows.map((r) => r.fir))) },
      { type: 'text', name: 'num', label: 'N° documento', flex: '0 1 140px' },
      { type: 'date', name: 'd1', label: 'Fecha pago desde', flex: '0 1 160px' },
      { type: 'date', name: 'd2', label: 'Fecha pago hasta', flex: '0 1 160px' },
      { type: 'text', name: 'com', label: 'Comentario contiene', flex: '1 1 200px' },
    ],
    match: (r, f) =>
      (!f.remp || r.remp === f.remp) &&
      (contains(r.prov, f.prov) || rutContains(r.rprov, f.prov)) &&
      (!f.glosa || r.glosa === f.glosa) &&
      (!f.est || r.est === f.est) &&
      (!f.fir || r.fir === f.fir) &&
      contains(r.num, f.num) &&
      inRange(r.fp, f.d1, f.d2) &&
      contains(r.com, f.com),
    count: (rows) => int(rows.length) + ' pagos · ' + money(rows.reduce((s, r) => s + r.monto, 0)) + ' · ' + uf(rows.reduce((s, r) => s + r.uf, 0)),
    minWidth: 1600,
    defaultSort: { key: 'fp', dir: -1 },
    columns: [
      { key: 'fp', label: 'Fecha pago', cell: (r) => fecha(r.fp) },
      { key: 'emp', label: 'Empresa', wrap: true },
      { key: 'remp', label: 'RUT empresa' },
      { key: 'fir', label: 'Firmas', cell: (r) => <span className="pill">{r.fir}</span> },
      { key: 'prov', label: 'Proveedor', wrap: true },
      { key: 'rprov', label: 'RUT proveedor' },
      { key: 'num', label: 'N° doc.', num: true },
      { key: 'monto', label: 'Monto $', num: true, cell: (r) => <b>{money(r.monto)}</b> },
      { key: 'uf', label: 'Monto UF', num: true, cell: (r) => dec2(r.uf) },
      { key: 'glosa', label: 'Glosa', wrap: true },
      { key: 'est', label: 'Estado', cell: (r) => <span className={'st ' + estCls(r.est)}>{r.est}</span> },
      { key: 'com', label: 'Comentario', wrap: true },
    ],
  },
}
