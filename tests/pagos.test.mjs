import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { book, loadSample, mod, plain, round, sample, XLSX } from './helpers.mjs'

const M = mod('pagos')
const { totales, rangoPeriodo } = M.calc
const FILE = 'Registro_Pagos_v1.xlsx'
const H = ['EMPRESA', 'RUT EMPRESA', 'FIRMAS', 'PROVEEDOR', 'RUT PROVEEDOR', 'N° DOCUMENTO', 'MONTO A PAGAR', 'FECHA PAGO', 'GLOSA', 'ESTADO', 'COMENTARIO', 'UF FECHA', 'MONTO UF']
const pad = (r) => [null, null, ...r]

describe('Pagos · limpieza', () => {
  const wb = book({
    'Informe Pago': [
      [],
      [null, null, 'REGISTRO DE PAGOS'],
      [],
      [],
      pad(H),
      pad(['Mda Gestion Spa', '76754384-0', 'MDA', 'Prov', '1-9', 1, 1000, 46370, 'pago proveedores', 'pagado', '', 40000, null]),
      pad(['MDA GESTION SPA', '76754384-0', 'MDA', 'Prov', '1-9', 2, 2000, 46370, 'PAGO PROVEEDORES', 'PENDIENTE', '', 40000, 0.05]),
      pad(['Mda Gestion Spa', '76754384-0', 'MDA', 'Prov', '1-9', 3, 500, 46370, 'PAGO X', 'ANULADO', '', 40000, null]),
    ],
  })
  const { rows } = M.parse(wb)
  it('nombre más frecuente por RUT, glosa y estado en mayúsculas, UF calculada', () => {
    assert.deepEqual(plain([...new Set(rows.map((r) => r.emp))]), ['Mda Gestion Spa'])
    assert.equal(rows[0].glosa, 'PAGO PROVEEDORES')
    assert.equal(rows[0].est, 'PAGADO')
    assert.equal(rows[0].uf, 0.025)
    assert.equal(rows[1].uf, 0.05)
    assert.equal(rows[0].fp, '2026-12-14')
  })
  it('otros estados se agrupan aparte', () => {
    const t = totales(rows, 'clp')
    assert.deepEqual([t.pag, t.pen, t.otr, t.t], [1000, 2000, 500, 3500])
  })
  it('períodos relativos a la fecha de corte', () => {
    assert.deepEqual([...rangoPeriodo('mes', '2026-12-14')], ['2026-12-01', '2026-12-31'])
    assert.deepEqual([...rangoPeriodo('12m', '2026-12-14')], ['2026-01-01', '2026-12-31'])
    assert.deepEqual([...rangoPeriodo('todo', '2026-12-14')], ['', ''])
  })
})

/*
 * Las cifras del enunciado (3.156 registros) corresponden a una versión anterior del Registro de
 * Pagos. El archivo de muestras/ es posterior: se concilia contra una suma directa de la hoja.
 */
describe('Pagos · cifras de control (' + FILE + ')', { skip: !sample(FILE) }, () => {
  const wb = sample(FILE) ? loadSample(FILE) : null
  const grid = wb ? XLSX.utils.sheet_to_json(wb.Sheets['Informe Pago'], { header: 1, raw: true, defval: null }) : []
  it('cuadra con la suma directa de la hoja', () => {
    const { rows } = M.parse(wb)
    const data = grid.slice(5).filter((r) => r && r[2] && r[3])
    const sum = data.reduce((s, r) => s + r[8], 0)
    assert.equal(rows.length, data.length)
    const t = totales(rows, 'clp')
    assert.equal(round(t.t), round(sum))
    assert.equal(round(t.pag + t.pen + t.otr), round(t.t))
  })
  it('cifras del archivo entregado: 3.170 registros; 15 pendientes', () => {
    const { rows } = M.parse(wb)
    const t = totales(rows, 'clp')
    assert.equal(rows.length, 3170)
    assert.equal(rows.filter((r) => r.est === 'PENDIENTE').length, 15)
    assert.equal(round(t.t), 37338070171)
    assert.equal(t.otr, 0)
    const reg = grid.find((r) => r && r.includes('TOTAL REGISTRADO'))
    assert.equal(round(t.pen), reg[reg.indexOf('TOTAL REGISTRADO') + 1])
  })
  it('el informe se dibuja sin errores', () => {
    const { rows } = M.parse(wb)
    const html = M.report.render({ rows, meta: { corte: '2026-12-15' } }, M.report.init())
    assert.match(html, /Obligaciones pagadas/)
  })
})
