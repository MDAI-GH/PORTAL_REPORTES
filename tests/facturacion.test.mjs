import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { loadSample, mod, plain, round, sample } from './helpers.mjs'

const M = mod('facturacion')
const { fcState, totals, withState, FC_COLS } = M.calc
const FILE = 'Contratos_Ltda_V4.1.xlsm'
const CORTE = '2026-12-14'

describe('Facturación · estados con la fecha de corte', () => {
  it('ESTADO deducido si falta, ESTADO 2 y ESTADO DE PAGO', () => {
    assert.deepEqual(plain(fcState({ es: '', mcr: 100, mp2: 0, dif: 0, fv: '2026-01-01' }, CORTE)), { es: 'Cobrado', es2: 'Vencida', ep: 'Cobrado' })
    assert.deepEqual(plain(fcState({ es: '', mcr: 100, mp2: 0, dif: 5, fv: '2026-01-01' }, CORTE)), { es: 'Cobrado parcial', es2: 'Vencida', ep: 'Cobrado parcial vencida' })
    assert.equal(fcState({ es: '', mcr: 100, mp2: 0, dif: 5, fv: '2027-01-01' }, CORTE).ep, 'Cobrado parcial')
    assert.equal(fcState({ es: 'Por cobrar', fv: '2026-12-13' }, CORTE).ep, 'Por cobrar vencida')
    assert.equal(fcState({ es: 'Por cobrar', fv: '2026-12-14' }, CORTE).ep, 'Por cobrar por vencer')
    assert.deepEqual(plain(fcState({ es: '', mcr: 0, fv: null }, CORTE)), { es: 'Por cobrar', es2: 'Por vencer', ep: 'Por cobrar por vencer' })
  })
})

describe('Facturación y Cobranza · cifras de control (' + FILE + ', corte 14/12/2026)', { skip: !sample(FILE) }, () => {
  const p = sample(FILE) ? M.parse(loadSample(FILE)) : null
  it('lee las 32 columnas de la hoja Base', () => {
    const cols = p.extra.columnas
    assert.equal(Object.keys(cols).length, 32)
    for (const [k, h] of FC_COLS) assert.equal(cols[k], h)
  })
  it('412 cuotas; contrato, cobrado, por vencer, vencido, notas de venta y facturado', () => {
    const rows = withState(p.rows, CORTE)
    assert.equal(rows.length, 412)
    const T = totals(rows)
    assert.equal(round(T.c, 2), 97649.1)
    assert.ok(Math.abs(T.c - 97649.09) < 0.01)
    assert.equal(round(T.cb, 2), 31822.1)
    assert.equal(round(T.pv, 2), 50037.72)
    assert.ok(Math.abs(T.ve - 15789.27) < 0.01)
    assert.equal(round(T.nv, 2), 36389.03)
    assert.equal(round(T.fa, 2), 26445.76)
    assert.equal(round(T.cb + T.pv + T.ve + T.ot, 4), round(T.c, 4))
  })
  it('el informe se dibuja sin errores', () => {
    const html = M.report.render({ rows: p.rows, meta: { corte: CORTE } }, M.report.init())
    assert.match(html, /97\.649,10/)
  })
})
