import { dec2, int, mesCorto, mesLargo, money, rutContains, contains, fechaHora, uniq } from '../../lib/format'
import type { ModuleDef } from '../types'
import { mergeHistorico, parseCierre, type CsRow, type Indicadores } from './parser'
import { CierreSaldosReport } from './Report'

type Row = CsRow & { uf?: number | null; usd?: number | null }
const opts = (vals: string[]): Array<[string, string]> => vals.map((v) => [v, v])

export const cierreSaldos: ModuleDef<Row> = {
  id: 'cierre-saldos',
  label: 'Cierre de Saldos',
  section: 'TESORERÍA',
  hint: 'Sube el Informe de Cierre de Saldos (NN._Informe_de_Cierre_Saldos_<Mes>_<Año>.xlsx, hoja “Cierre Mensual Saldos”). Puedes subir varios meses o años, de una vez o en distintos días: se acumulan en un histórico.',
  upload: 'history',
  parse: (wb, name) => parseCierre(wb, name),
  merge: (old, add) => mergeHistorico(old, add),
  extraMeta: (rows, parsed, ctx) => {
    const ind: Indicadores = { ...((ctx.prev?.extra?.ind as Indicadores) || {}) }
    // los indicadores del archivo más reciente prevalecen
    for (const p of [...parsed].sort((a, b) => String(a.corteSugerido).localeCompare(String(b.corteSugerido)))) Object.assign(ind, (p.extra?.ind as Indicadores) || {})
    const meses = uniq(rows.map((r) => r.mes))
    return { ind: Object.fromEntries(Object.entries(ind).filter(([m]) => meses.includes(m))), meses }
  },
  stamp: (meta) => {
    const ms = (meta.extra?.meses as string[]) || []
    const a = ms[0]
    const b = ms[ms.length - 1]
    return {
      ok: ms.length > 0,
      text: (
        <>
          Último cierre: <b>{mesLargo(b)}</b> · histórico {mesCorto(a)} a {mesCorto(b)} ({ms.length} {ms.length === 1 ? 'mes' : 'meses'}) · cargada {fechaHora(meta.cargado)}
        </>
      ),
    }
  },
  Report: CierreSaldosReport,
  base: {
    prep: (rows, meta) => {
      const ind = (meta.extra?.ind as Indicadores) || {}
      return rows.map((r) => {
        const x = ind[r.mes]
        return { ...r, uf: x?.uf ? r.saldo / x.uf : null, usd: x?.usd ? r.saldo / x.usd : null }
      })
    },
    filters: [
      { type: 'select', name: 'g', label: 'Grupo', flex: '0 1 160px', options: (rows) => opts(uniq(rows.map((r) => r.g))) },
      { type: 'select', name: 'emp', label: 'Empresa', flex: '1 1 260px', options: (rows) => opts(uniq(rows.map((r) => r.emp))) },
      { type: 'text', name: 'rut', label: 'RUT empresa', flex: '0 1 150px', placeholder: '76.754.384-0' },
      { type: 'select', name: 'ban', label: 'Banco', flex: '0 1 190px', options: (rows) => opts(uniq(rows.map((r) => r.ban))) },
      { type: 'select', name: 'ent', label: 'Entidad financiera', flex: '0 1 200px', options: (rows) => opts(uniq(rows.map((r) => r.ent))) },
      { type: 'text', name: 'cta', label: 'Cuenta corriente', flex: '0 1 160px' },
      { type: 'month', name: 'm1', label: 'Mes desde', flex: '0 1 170px' },
      { type: 'month', name: 'm2', label: 'Mes hasta', flex: '0 1 170px' },
    ],
    match: (r, f) =>
      (!f.g || r.g === f.g) &&
      (!f.emp || r.emp === f.emp) &&
      rutContains(r.rut, f.rut) &&
      (!f.ban || r.ban === f.ban) &&
      (!f.ent || r.ent === f.ent) &&
      contains(r.cta, f.cta) &&
      (!f.m1 || r.mes >= f.m1) &&
      (!f.m2 || r.mes <= f.m2),
    count: (rows) => {
      const ms = uniq(rows.map((r) => r.mes))
      return int(rows.length) + ' saldos · ' + ms.length + (ms.length === 1 ? ' mes · total ' + money(rows.reduce((s, r) => s + r.saldo, 0)) : ' meses')
    },
    minWidth: 1300,
    defaultSort: { key: 'mes', dir: -1 },
    columns: [
      { key: 'mes', label: 'Mes', cell: (r) => mesLargo(r.mes), value: (r) => r.mes },
      { key: 'g', label: 'Grupo', cell: (r) => <span className="pill">{r.g}</span> },
      { key: 'rut', label: 'RUT' },
      { key: 'emp', label: 'Empresa', wrap: true },
      { key: 'ent', label: 'Entidad financiera' },
      { key: 'ban', label: 'Banco' },
      { key: 'cta', label: 'Cuenta corriente' },
      { key: 'saldo', label: 'Saldo cierre', num: true, cell: (r) => <b className={r.saldo < 0 ? 'ng' : ''}>{money(r.saldo)}</b> },
      { key: 'uf', label: 'Equivalente UF', num: true, cell: (r) => (r.uf == null ? '–' : dec2(r.uf)) },
      { key: 'usd', label: 'Equivalente USD', num: true, cell: (r) => (r.usd == null ? '–' : dec2(r.usd)) },
    ],
  },
}
