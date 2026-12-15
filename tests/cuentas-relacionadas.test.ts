import { describe, expect, it } from 'vitest'
import { buildDataset } from '../src/lib/upload'
import { cuentasRelacionadas as mod } from '../src/modules/cuentas-relacionadas'
import { pivot, sumAccount } from '../src/modules/cuentas-relacionadas/calc'
import { parseCuentasRelacionadas, type CrRow } from '../src/modules/cuentas-relacionadas/parser'
import { book, loadSample, sample } from './helpers'

const FILES = ['110712_al_14.12.xlsx', '210502_al_14.12.xlsx', '210503_al_14.12.xlsx']
const H = ['CuentaContable', 'RUT', 'ClienteProveedor', 'Documento', 'NumDocumento', 'FechaEmision', 'FechaVencimiento', 'U. Negocio', 'Debe', 'Haber', 'Saldo']
const mk = (cta: string, saldo: number) => book({ 'Cuenta corriente': [H, [cta, '1-9', 'CP', 'AJ', 1, '01/01/2026', '01/01/2026', 'UN', 0, 0, saldo], ['', '', '', '', '', '', '', '', '', 'Total: ', saldo]] })

describe('Cuentas Relacionadas · carga por cuenta', () => {
  it('detecta la cuenta por CuentaContable o por el nombre del archivo', () => {
    expect(parseCuentasRelacionadas(mk('210502', -5), 'x.xlsx').account).toBe('210502')
    expect(parseCuentasRelacionadas(mk('', -5), '210503_al_14.12.xlsx').account).toBe('210503')
  })
  it('cada archivo reemplaza solo su cuenta', () => {
    const a = parseCuentasRelacionadas(mk('110712', 100), 'a')
    const b = parseCuentasRelacionadas(mk('210502', -40), 'b')
    const first = buildDataset(mod, { modId: mod.id, corte: '2026-12-14', items: [{ name: 'a', parsed: a }, { name: 'b', parsed: b }] }, { corte: '2026-12-14', usuario: 'x', prev: null, accounts: ['110712', '210502'] })
    const c = parseCuentasRelacionadas(mk('210502', -10), 'c')
    const second = buildDataset(mod, { modId: mod.id, corte: '2026-12-15', items: [{ name: 'c', parsed: c }] }, { corte: '2026-12-15', usuario: 'x', prev: first, accounts: ['210502'] })
    const rows = second.rows as CrRow[]
    expect(sumAccount(rows, '110712')).toBe(100)
    expect(sumAccount(rows, '210502')).toBe(-10)
    const cuentas = second.meta.extra!.cuentas as Record<string, { corte: string }>
    expect(cuentas['110712'].corte).toBe('2026-12-14')
    expect(cuentas['210502'].corte).toBe('2026-12-15')
  })
})

describe.skipIf(FILES.some((f) => !sample(f)))('Cuentas Relacionadas · cifras de control', () => {
  it('2.530 documentos; 110712, 210502, 210503 y posición neta', () => {
    const parsed = FILES.map((f) => parseCuentasRelacionadas(loadSample(f), f))
    expect(parsed.map((p) => p.account)).toEqual(['110712', '210502', '210503'])
    const ds = buildDataset(mod, { modId: mod.id, corte: '2026-12-14', items: parsed.map((p, i) => ({ name: FILES[i], parsed: p })) }, { corte: '2026-12-14', usuario: 'x', prev: null, accounts: ['110712', '210502', '210503'] })
    const rows = ds.rows as CrRow[]
    expect(rows).toHaveLength(2530)
    const { total } = pivot(rows, 'un')
    expect(total['110712']).toBe(10930903459)
    expect(total['210502']).toBe(-8479595236)
    expect(total['210503']).toBe(-6565166360)
    expect(total.t).toBe(-4113858137)
    // agrupando por ClienteProveedor el total es el mismo
    expect(pivot(rows, 'cp').total.t).toBe(-4113858137)
  })
})
