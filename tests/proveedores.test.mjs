import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { book, loadSample, mod, sample } from './helpers.mjs'

const M = mod('proveedores')
const { tramo, totales, deudaVencida } = M.calc
const FILE = 'Informe_Proveedores_14.12.xlsx'
const CORTE = '2026-12-14'

describe('Proveedores · tramos', () => {
  it('por vencer si días ≤ 0', () => {
    assert.equal(tramo(0), 'pv')
    assert.equal(tramo(-3), 'pv')
    assert.equal(tramo(null), 'pv')
    assert.equal(tramo(30), 'b30')
    assert.equal(tramo(31), 'b60')
    assert.equal(tramo(90), 'b90')
    assert.equal(tramo(91), 'b90p')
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
    const { rows } = M.parse(wb)
    assert.equal(rows.length, 2)
    assert.equal(totales(rows, CORTE, 'venc').t, 70)
    assert.equal(totales(rows, CORTE, 'venc').b60, 70)
  })
})

describe('Proveedores · cifras de control (' + FILE + ')', { skip: !sample(FILE) }, () => {
  it('349 documentos y deuda total $3.469.980.946 (cuadra con la fila Total del ERP)', () => {
    const { rows } = M.parse(loadSample(FILE))
    assert.equal(rows.length, 349)
    const t = totales(rows, CORTE, 'venc')
    assert.equal(t.t, 3469980946)
    assert.equal(t.pv + t.b30 + t.b60 + t.b90 + t.b90p, 3469980946)
    assert.equal(totales(rows, CORTE, 'emi').t, 3469980946)
    assert.ok(deudaVencida(rows, CORTE) <= t.t)
  })
  it('el informe y la base se dibujan sin errores', () => {
    const { rows } = M.parse(loadSample(FILE))
    const data = { rows, meta: { corte: CORTE } }
    const html = M.report.render(data, M.report.init())
    assert.match(html, /\$3\.469\.980\.946/)
  })
})
