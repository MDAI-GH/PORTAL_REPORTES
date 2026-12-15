import { contains, dayNumber, fecha, inRange, int, money, rutContains, uniq } from '../../lib/format'
import type { ModuleDef } from '../types'
import { parseProveedores, type ProvRow } from './parser'
import { ProveedoresReport } from './Report'

type Row = ProvRow & { dias?: number | null }
const opts = (vals: string[]): Array<[string, string]> => vals.map((v) => [v, v])

export const proveedores: ModuleDef<Row> = {
  id: 'proveedores',
  label: 'Proveedores',
  section: 'TESORERÍA',
  hint: 'Exporta desde Manager la cuenta corriente de proveedores (Informe_Proveedores_dd.mm.xlsx, hoja “Cuenta corriente”).',
  upload: 'single',
  parse: (wb) => parseProveedores(wb),
  Report: ProveedoresReport,
  base: {
    prep: (rows, meta) => rows.map((r) => ({ ...r, dias: r.fv ? dayNumber(meta.corte) - dayNumber(r.fv) : null })),
    filters: [
      { type: 'select', name: 'emp', label: 'Empresa', flex: '1 1 240px', options: (rows) => opts(uniq(rows.map((r) => r.emp))) },
      { type: 'text', name: 'rut', label: 'RUT proveedor', flex: '1 1 150px', placeholder: '76016153-5' },
      { type: 'text', name: 'prov', label: 'Proveedor', flex: '1 1 220px', placeholder: 'Nombre', suggest: (r) => r.prov },
      { type: 'select', name: 'doc', label: 'Tipo de documento', flex: '0 1 160px', options: (rows) => opts(uniq(rows.map((r) => r.doc))) },
      { type: 'text', name: 'num', label: 'N° documento', flex: '0 1 140px' },
      { type: 'choice', name: 'dk', label: 'Fecha según', flex: '0 1 150px', choices: [['fe', 'Emisión'], ['fv', 'Vencimiento']] },
      { type: 'date', name: 'd1', label: 'Desde', flex: '0 1 160px' },
      { type: 'date', name: 'd2', label: 'Hasta', flex: '0 1 160px' },
    ],
    match: (r, f) =>
      (!f.emp || r.emp === f.emp) &&
      rutContains(r.rut, f.rut) &&
      contains(r.prov, f.prov) &&
      (!f.doc || r.doc === f.doc) &&
      contains(r.num, f.num) &&
      inRange(f.dk === 'fv' ? r.fv : r.fe, f.d1, f.d2),
    count: (rows) => int(rows.length) + ' documentos · deuda ' + money(-rows.reduce((s, r) => s + r.saldo, 0)),
    minWidth: 1500,
    defaultSort: { key: 'fv', dir: 1 },
    columns: [
      { key: 'emp', label: 'Empresa', wrap: true },
      { key: 'rut', label: 'RUT' },
      { key: 'prov', label: 'Proveedor', wrap: true },
      { key: 'doc', label: 'Tipo doc.', cell: (r) => <span className="pill">{r.doc}</span> },
      { key: 'num', label: 'N° doc.', num: true },
      { key: 'fe', label: 'F. emisión', cell: (r) => fecha(r.fe) },
      { key: 'fv', label: 'F. vencimiento', cell: (r) => fecha(r.fv) },
      {
        key: 'dias',
        label: 'Días venc.',
        num: true,
        cell: (r) => (r.dias == null ? '' : r.dias > 0 ? <span className={r.dias > 90 ? 'warn b' : ''}>{r.dias}</span> : 'Por vencer'),
      },
      { key: 'debe', label: 'Debe', num: true, cell: (r) => money(r.debe) },
      { key: 'haber', label: 'Haber', num: true, cell: (r) => money(r.haber) },
      { key: 'saldo', label: 'Saldo', num: true, cell: (r) => <b className={r.saldo > 0 ? 'pos' : ''}>{money(r.saldo)}</b> },
      { key: 'cc', label: 'Centro costo' },
      { key: 'det', label: 'Detalle', wrap: true },
    ],
  },
}
