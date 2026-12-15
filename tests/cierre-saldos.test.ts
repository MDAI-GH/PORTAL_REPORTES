import { describe, expect, it } from 'vitest'
import { buildDataset } from '../src/lib/upload'
import { cierreSaldos as mod } from '../src/modules/cierre-saldos'
import { conv, sinMovimiento, sumMes } from '../src/modules/cierre-saldos/calc'
import { bancoNormalizado, mergeHistorico, parseCierre, type CsRow, type Indicadores } from '../src/modules/cierre-saldos/parser'
import { book, loadSample, round, sample } from './helpers'

const FILE = '11._Informe_de_Cierre_Saldos_Noviembre_2026.xlsx'

describe('Cierre de Saldos · transformación', () => {
  it('normaliza bancos', () => {
    expect(bancoNormalizado('Banco Santander 1')).toBe('Banco Santander')
    expect(bancoNormalizado('Banco Santander USD')).toBe('Banco Santander')
    expect(bancoNormalizado('Banco Itau')).toBe('Banco Itaú')
    expect(bancoNormalizado('Banco Chile')).toBe('Banco de Chile')
    expect(bancoNormalizado('Banco BCI ')).toBe('Banco BCI')
  })
  const H = [null, 'RUT', 'EMPRESA', 'Entidad Financiera', 'Cuenta Corriente', 46023, 46054, 46082]
  const wb = book({
    'Cierre Mensual Saldos': [
      [null, 'Bancos Gestoras'],
      H,
      [null, '1-9', 'emp  uno ', 'Banco Santander 1', '11', 10, 20, 20],
      [null, null, null, null, 'Totales', 10, 20, 20],
      [null, 'Bancos Inmobiliarias'],
      H,
      [null, '2-7', 'Dos', 'Banco Santander 1', '22', null, 5, 5],
      [null, '2-7', 'Dos', 'Banco Itau', '23', 0, 0, 5],
    ],
    UF: [['DIA', 'UF'], [46022, 39000], [46053, 39100], [46054, 39200], [46081, 39300]],
  })
  const p = parseCierre(wb)
  it('formato largo; celdas vacías no son cero; un título no es una fila de datos', () => {
    expect(p.rows.filter((r) => r.rut === '2-7' && r.cta === '22').map((r) => r.mes)).toEqual(['2026-02', '2026-03'])
    expect(p.rows.find((r) => r.rut === '1-9')).toMatchObject({ g: 'Gestora', emp: 'EMP UNO', ban: 'Banco Santander' })
    expect(p.rows.filter((r) => r.g === 'Inmobiliaria')).toHaveLength(5)
    expect(p.fc).toBe('2026-03')
  })
  it('UF de cierre = último valor del mes', () => {
    expect(p.ind['2026-01'].uf).toBe(39100) // 31-01-2026
    expect(p.ind['2026-02'].uf).toBe(39300)
  })
  it('histórico: prevalece el archivo cuyo último mes es más reciente', () => {
    const r = (mes: string, saldo: number, fc: string, cta = '1'): CsRow => ({ mes, g: 'Gestora', rut: '1', emp: 'E', ent: 'B', ban: 'B', cta, saldo, fc })
    const old = [r('2026-01', 1, '2026-02'), r('2026-02', 2, '2026-02'), r('2026-02', 9, '2026-02', '2')]
    const nuevo = [r('2026-02', 3, '2026-03'), r('2026-03', 4, '2026-03')]
    const m = mergeHistorico(old, nuevo)
    expect(m.map((x) => [x.mes, x.saldo])).toEqual([['2026-01', 1], ['2026-02', 3], ['2026-03', 4]])
    // un archivo más antiguo no pisa meses de uno más nuevo
    const m2 = mergeHistorico(m, [r('2026-02', 7, '2026-02')])
    expect(m2.find((x) => x.mes === '2026-02')!.saldo).toBe(3)
  })
  it('cuentas sin movimiento', () => {
    expect(sinMovimiento(p.rows, ['2026-01', '2026-02', '2026-03'], '2026-03').map((x) => x.r.cta)).toEqual([])
    expect(sinMovimiento(p.rows, ['2026-01', '2026-02', '2026-03'], '2026-03').length).toBe(0)
  })
})

describe.skipIf(!sample(FILE))('Cierre de Saldos · cifras de control (' + FILE + ')', () => {
  const p = sample(FILE) ? parseCierre(loadSample(FILE), FILE) : null
  it('noviembre 2026: total, gestoras, inmobiliarias, UF, USD y variación vs octubre', () => {
    const rows = p!.rows
    expect(p!.fc).toBe('2026-11')
    expect(sumMes(rows, '2026-11')).toBe(2079711720)
    expect(sumMes(rows, '2026-11', (r) => r.g === 'Gestora')).toBe(92448125)
    expect(sumMes(rows, '2026-11', (r) => r.g === 'Inmobiliaria')).toBe(1987263595)
    expect(p!.ind['2026-11']).toEqual({ uf: 41439.89, usd: 1033.62 })
    expect(round(conv(2079711720, '2026-11', 'uf', p!.ind)!, 2)).toBe(50186.23)
    expect(round(conv(2079711720, '2026-11', 'usd', p!.ind)!)).toBe(2012066)
    const v = sumMes(rows, '2026-11') - sumMes(rows, '2026-10')
    expect(v).toBe(-266695295)
    expect(round((v / sumMes(rows, '2026-10')) * 100, 1)).toBe(-11.4)
    expect(sumMes(rows, '2026-08')).toBe(3347663884)
  })
  it('histórico ene-2026 a nov-2026 (11 meses) y fecha de corte sugerida', () => {
    const ds = buildDataset(mod, { modId: mod.id, corte: '2026-11-30', items: [{ name: FILE, parsed: p! }] }, { corte: '2026-11-30', usuario: 'x', prev: null })
    expect(ds.meta.extra!.meses).toHaveLength(11)
    expect((ds.meta.extra!.meses as string[])[0]).toBe('2026-01')
    expect(Object.keys(ds.meta.extra!.ind as Indicadores)).toHaveLength(11)
    // cargar el mismo archivo otra vez no duplica
    const again = buildDataset(mod, { modId: mod.id, corte: '2026-11-30', items: [{ name: FILE, parsed: p! }] }, { corte: '2026-11-30', usuario: 'x', prev: ds })
    expect(again.rows).toHaveLength(ds.rows.length)
  })
})
