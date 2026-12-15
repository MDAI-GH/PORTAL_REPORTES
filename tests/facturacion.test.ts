import { describe, expect, it } from 'vitest'
import { fcState, totals, withState } from '../src/modules/facturacion/calc'
import { FC_COLS, parseFacturacion } from '../src/modules/facturacion/parser'
import { loadSample, round, sample } from './helpers'

const FILE = 'Contratos_Ltda_V4.1.xlsm'
const CORTE = '2026-12-14'

describe('Facturación · estados con la fecha de corte', () => {
  it('ESTADO deducido si falta, ESTADO 2 y ESTADO DE PAGO', () => {
    expect(fcState({ es: '', mcr: 100, mp2: 0, dif: 0, fv: '2026-01-01' }, CORTE)).toEqual({ es: 'Cobrado', es2: 'Vencida', ep: 'Cobrado' })
    expect(fcState({ es: '', mcr: 100, mp2: 0, dif: 5, fv: '2026-01-01' }, CORTE)).toEqual({ es: 'Cobrado parcial', es2: 'Vencida', ep: 'Cobrado parcial vencida' })
    expect(fcState({ es: '', mcr: 100, mp2: 0, dif: 5, fv: '2027-01-01' }, CORTE).ep).toBe('Cobrado parcial')
    expect(fcState({ es: 'Por cobrar', fv: '2026-12-13' }, CORTE).ep).toBe('Por cobrar vencida')
    expect(fcState({ es: 'Por cobrar', fv: '2026-12-14' }, CORTE).ep).toBe('Por cobrar por vencer')
    expect(fcState({ es: '', mcr: 0, fv: null }, CORTE)).toEqual({ es: 'Por cobrar', es2: 'Por vencer', ep: 'Por cobrar por vencer' })
  })
})

describe.skipIf(!sample(FILE))('Facturación y Cobranza · cifras de control (' + FILE + ', corte 14/12/2026)', () => {
  const p = sample(FILE) ? parseFacturacion(loadSample(FILE)) : null
  it('lee las 32 columnas de la hoja Base', () => {
    const cols = p!.extra!.columnas as Record<string, string>
    expect(Object.keys(cols)).toHaveLength(32)
    for (const [k, h] of FC_COLS) expect(cols[k]).toBe(h)
  })
  it('412 cuotas; contrato, cobrado, por vencer, vencido, notas de venta y facturado', () => {
    const rows = withState(p!.rows, CORTE)
    expect(rows).toHaveLength(412)
    const T = totals(rows)
    expect(round(T.c, 2)).toBe(97649.1) // UF 97.649,09 (97.649,095 redondeado)
    expect(Math.abs(T.c - 97649.09)).toBeLessThan(0.01)
    expect(round(T.cb, 2)).toBe(31822.1)
    expect(round(T.pv, 2)).toBe(50037.72)
    expect(Math.abs(T.ve - 15789.27)).toBeLessThan(0.01)
    expect(round(T.nv, 2)).toBe(36389.03)
    expect(round(T.fa, 2)).toBe(26445.76)
    expect(round(T.cb + T.pv + T.ve + T.ot, 4)).toBe(round(T.c, 4))
  })
})
