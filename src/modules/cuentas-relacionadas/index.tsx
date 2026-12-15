import { contains, fecha, inRange, int, money, rutContains, uniq } from '../../lib/format'
import type { ModuleDef } from '../types'
import { CR_ACCOUNTS, CR_CODES, parseCuentasRelacionadas, type CrRow } from './parser'
import { CuentasRelacionadasReport } from './Report'

const opts = (vals: string[]): Array<[string, string]> => vals.map((v) => [v, v])
const SHORT: Record<string, string> = { '110712': 'Por cobrar EERR $', '210502': 'Por pagar EERR $', '210503': 'Por pagar EERR UF' }

interface Cuentas {
  [code: string]: { corte: string; archivo: string; n: number; cargado: string }
}

export const cuentasRelacionadas: ModuleDef<CrRow> = {
  id: 'cuentas-relacionadas',
  label: 'Cuentas Relacionadas',
  section: 'CONTABILIDAD',
  hint: 'Sube los Excel de cuenta corriente de Manager: 110712 (por cobrar $), 210502 (por pagar $) y 210503 (por pagar UF). Puedes subir 1, 2 o los 3 a la vez: cada archivo reemplaza solo su cuenta.',
  upload: 'accounts',
  accounts: CR_ACCOUNTS,
  accountOf: (r) => r.cta,
  withAccount: (r, cta) => ({ ...r, cta }),
  parse: parseCuentasRelacionadas,
  extraMeta: (rows, _parsed, ctx) => {
    const prev = ((ctx.prev?.extra?.cuentas as Cuentas) || {}) as Cuentas
    const cuentas: Cuentas = { ...prev }
    ;(ctx.accounts || []).forEach((a, i) => {
      cuentas[a] = { corte: ctx.corte, archivo: ctx.files[i], n: rows.filter((r) => r.cta === a).length, cargado: ctx.cargado }
    })
    return { cuentas }
  },
  stamp: (meta) => {
    const c = (meta.extra?.cuentas as Cuentas) || {}
    return {
      ok: CR_CODES.every((a) => c[a]),
      text: (
        <>
          Última actualización ·{' '}
          {CR_CODES.map((a, i) => (
            <span key={a}>
              {i > 0 && ' · '}
              {a}: {c[a] ? <b>corte {fecha(c[a].corte)}</b> : <b className="warn">sin cargar</b>}
            </span>
          ))}{' '}
          · {int(meta.n)} registros
        </>
      ),
    }
  },
  Report: CuentasRelacionadasReport,
  base: {
    filters: [
      { type: 'select', name: 'cta', label: 'Cuenta', flex: '1 1 220px', options: (rows) => uniq(rows.map((r) => r.cta)).map((a) => [a, a + ' · ' + (SHORT[a] || '')]) },
      { type: 'select', name: 'un', label: 'U. de Negocio', flex: '1 1 240px', options: (rows) => opts(uniq(rows.map((r) => r.un))) },
      { type: 'text', name: 'rut', label: 'RUT', flex: '0 1 150px', placeholder: '76754384-0' },
      { type: 'text', name: 'cp', label: 'ClienteProveedor', flex: '1 1 220px', placeholder: 'Nombre', suggest: (r) => r.cp },
      { type: 'select', name: 'doc', label: 'Tipo documento', flex: '0 1 150px', options: (rows) => opts(uniq(rows.map((r) => r.doc))) },
      { type: 'text', name: 'num', label: 'N° documento', flex: '0 1 140px' },
      { type: 'choice', name: 'dk', label: 'Fecha según', flex: '0 1 150px', choices: [['fe', 'Emisión'], ['fv', 'Vencimiento']] },
      { type: 'date', name: 'd1', label: 'Desde', flex: '0 1 160px' },
      { type: 'date', name: 'd2', label: 'Hasta', flex: '0 1 160px' },
    ],
    match: (r, f) =>
      (!f.cta || r.cta === f.cta) &&
      (!f.un || r.un === f.un) &&
      rutContains(r.rut, f.rut) &&
      (!f.cp || r.cp === f.cp || contains(r.cp, f.cp)) &&
      (!f.doc || r.doc === f.doc) &&
      contains(r.num, f.num) &&
      inRange(f.dk === 'fv' ? r.fv : r.fe, f.d1, f.d2),
    count: (rows) => int(rows.length) + ' documentos · saldo neto ' + money(rows.reduce((s, r) => s + r.saldo, 0)),
    minWidth: 1450,
    defaultSort: { key: 'fe', dir: -1 },
    columns: [
      { key: 'cta', label: 'Cuenta', cell: (r) => <span className="pill">{r.cta}</span> },
      { key: 'un', label: 'U. de Negocio', wrap: true },
      { key: 'rut', label: 'RUT' },
      { key: 'cp', label: 'ClienteProveedor', wrap: true },
      { key: 'doc', label: 'Tipo doc.', cell: (r) => <span className="pill">{r.doc}</span> },
      { key: 'num', label: 'N° doc.', num: true },
      { key: 'fe', label: 'F. emisión', cell: (r) => fecha(r.fe) },
      { key: 'fv', label: 'F. vencimiento', cell: (r) => fecha(r.fv) },
      { key: 'debe', label: 'Debe', num: true, cell: (r) => money(r.debe) },
      { key: 'haber', label: 'Haber', num: true, cell: (r) => money(r.haber) },
      { key: 'saldo', label: 'Saldo', num: true, cell: (r) => <b className={r.saldo < 0 ? 'ng' : ''}>{money(r.saldo)}</b> },
      { key: 'det', label: 'Detalle', wrap: true },
    ],
  },
}
