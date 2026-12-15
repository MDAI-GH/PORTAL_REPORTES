import { describe, expect, it } from 'vitest'
import { deudaVencida, totales, tramo } from '../src/modules/proveedores/calc'
import { parseProveedores } from '../src/modules/proveedores/parser'
import { book, loadSample, sample } from './helpers'

const FILE = 'Informe_Proveedores_14.12.xlsx'
const CORTE = '2026-12-14'

describe('Proveedores · tramos', () => {
  it('por vencer si días ≤ 0', () => {
    expect(tramo(0)).toBe('pv')
    expect(tramo(-3)).toBe('pv')
    expect(tramo(null)).toBe('pv')
    expect(tramo(30)).toBe('b30')
    expect(tramo(31)).toBe('b60')
    expect(tramo(90)).toBe('b90')
    expect(tramo(91)).toBe('b90p')
  })
  it('las notas de crédito (saldo positivo) reducen la deuda; se ignora la fila Total', () => {
    const H = ['CuentaContable', 'RUT', 'ClienteProveedor', 'Documento', 'NumDocumento', 'FechaEmision', 'FechaVencimiento', 'Debe', 'Haber', 'Saldo', 'Empresa']
    const wb = book({
      'Cuenta corriente': [
        H,
        ['210401', '1-9', 'A', 'FCEE', 1, '01/10/2026', '01/11/2026', 0, 100, -100, 'E1'],
        ['210401', '1-9', 'A', 'NCE', 2, '01/10/2026', '01/11/2026', 30, 0, 30, 'E1'],
        ['', '', '', '', '', '', '', '', 'Total: ', -70, ''],
      ],
    })
    const { rows } = parseProveedores(wb)
    expect(rows).toHaveLength(2)
    expect(totales(rows, CORTE, 'venc').t).toBe(70)
    expect(totales(rows, CORTE, 'venc').b60).toBe(70)
  })
})

describe.skipIf(!sample(FILE))('Proveedores · cifras de control (' + FILE + ')', () => {
  it('349 documentos y deuda total $3.469.980.946 (cuadra con la fila Total del ERP)', () => {
    const { rows } = parseProveedores(loadSample(FILE))
    expect(rows).toHaveLength(349)
    const t = totales(rows, CORTE, 'venc')
    expect(t.t).toBe(3469980946)
    expect(t.pv + t.b30 + t.b60 + t.b90 + t.b90p).toBe(3469980946)
    // por emisión el total es el mismo
    expect(totales(rows, CORTE, 'emi').t).toBe(3469980946)
    expect(deudaVencida(rows, CORTE)).toBeLessThanOrEqual(t.t)
  })
})
