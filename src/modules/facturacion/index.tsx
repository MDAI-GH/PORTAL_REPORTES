import { dec2, fecha, inRange, int, money, uniq } from '../../lib/format'
import { projName } from '../../config/proyectos'
import type { ColumnDef, ModuleDef } from '../types'
import { fcState, type FcCalc } from './calc'
import { FC_COLS, parseFacturacion, type FcRow } from './parser'
import { FacturacionReport } from './Report'

const opts = (vals: string[]): Array<[string, string]> => vals.map((v) => [v, v])
const stCls = (v: string) => (/^cobrado$/i.test(v) ? 'ok' : /vencida/i.test(v) ? 'pend' : 'oth')

const columns: ColumnDef<FcCalc>[] = FC_COLS.map(([k, h, kind]) => {
  const c: ColumnDef<FcCalc> = { key: k, label: h, num: kind !== 'text' && kind !== 'date' }
  if (kind === 'date') c.cell = (r) => fecha(r[k] as string)
  else if (kind === 'uf') c.cell = (r) => (r[k] == null ? '' : dec2(r[k] as number))
  else if (kind === 'clp') c.cell = (r) => (r[k] == null ? '' : money(r[k] as number))
  else if (k === 'es' || k === 'ep') c.cell = (r) => (r[k] ? <span className={'st ' + stCls(String(r[k]))}>{r[k]}</span> : '')
  else if (k === 'pr') c.cell = (r) => <b>{projName(String(r.pr))}</b>
  if (k === 'pc') c.wrap = true
  return c
})

export const facturacion: ModuleDef<FcRow> = {
  id: 'facturacion',
  label: 'Facturación y Cobranza',
  section: 'TESORERÍA',
  hint: 'Sube la planilla de Contratos (Contratos_Ltda_V*.xlsm, hoja “Base”). Se leen los valores calculados guardados en cada celda; los estados se recalculan con la fecha de corte.',
  upload: 'single',
  parse: (wb) => parseFacturacion(wb),
  extraMeta: (_rows, parsed) => parsed[0]?.extra || {},
  Report: FacturacionReport,
  base: {
    // ESTADO 2 y ESTADO DE PAGO se recalculan con la fecha de corte (en el Excel usan HOY())
    prep: (rows, meta) => rows.map((r) => ({ ...r, ...fcState(r, meta.corte) })),
    filters: [
      { type: 'select', name: 'pr', label: 'Proyecto', flex: '0 1 160px', options: (rows) => uniq(rows.map((r) => String(r.pr))).map((p) => [p, projName(p)]) },
      { type: 'select', name: 'em', label: 'Empresa', flex: '0 1 170px', options: (rows) => opts(uniq(rows.map((r) => String(r.em ?? '')))) },
      { type: 'select', name: 'tc', label: 'Tipo de contrato', flex: '1 1 220px', options: (rows) => opts(uniq(rows.map((r) => String(r.tc ?? '')))) },
      { type: 'select', name: 'pc', label: 'Partida contrato', flex: '1 1 260px', options: (rows) => opts(uniq(rows.map((r) => String(r.pc ?? '')))) },
      { type: 'select', name: 'ge', label: 'Gerencia', flex: '0 1 190px', options: (rows) => opts(uniq(rows.map((r) => String(r.ge ?? '')))) },
      { type: 'select', name: 'ar', label: 'Área', flex: '0 1 190px', options: (rows) => opts(uniq(rows.map((r) => String(r.ar ?? '')))) },
      { type: 'select', name: 'es', label: 'Estado', flex: '0 1 150px', options: (rows) => opts(uniq(rows.map((r) => String(r.es ?? '')))) },
      { type: 'select', name: 'ep', label: 'Estado de pago', flex: '0 1 200px', options: (rows) => opts(uniq(rows.map((r) => String(r.ep ?? '')))) },
      { type: 'select', name: 'ec', label: 'Estado contabilidad', flex: '0 1 190px', options: (rows) => opts(uniq(rows.map((r) => String(r.ec ?? '')))) },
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
      inRange(r[f.dk || 'fv'] as string, f.d1, f.d2),
    count: (rows) => int(rows.length) + ' cuotas · UF ' + dec2(rows.reduce((s, r) => s + ((r.vc as number) || 0), 0)) + ' · a cobrar ' + money(rows.reduce((s, r) => s + ((r.mac as number) || 0), 0)),
    minWidth: 4200,
    defaultSort: { key: 'fv', dir: 1 },
    columns: columns as unknown as ColumnDef<FcRow>[],
  },
}
