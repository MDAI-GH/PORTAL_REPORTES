import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { MDA, XLSX, book, plain, sample, loadSample } from './helpers.mjs'

const V = MDA.MODS.ventas
const H = ['', 'STOCK INIC.', 'VENDIDAS', 'PROMESAS', 'CIERRES', 'RESERVAS', 'PRE RESERVAS', 'DESISTIDAS', 'STOCK FIN.']
const resumen = () => [
  [null, 46371], // 15-12-2026 (=HOY()-1)
  H,
  ['TOTAL MES', 100, 40, 2, 1, 3, 4, 1, 58],
  ['TOTAL DÍA', ' -', ' -', 1, 0, 0, 1, 0, ' -'],
  [],
  ['VIVIENDAS', 60, 30, 2, 1, 1, 2, 1, 28],
  ['NO VIVIENDAS', 40, 10, 0, 0, 2, 2, 0, 30],
  [],
  ['Departamento', 60, 30, 2, 1, 1, 2, 1, 28],
  ['Estacionamiento', 40, 10, 0, 0, 2, 2, 0, 30, '(*) nota estac.'],
  [],
  ['DETALLE VIVIENDAS', ...H.slice(1)],
  ['PROYECTO A', 35, 20, 1, 1, 1, 1, 0, 14],
  ['PROYECTO B', 25, 10, 1, 0, 0, 1, 1, 14],
  [],
  ['TOTAL VIVIENDAS', 60, 30, 2, 1, 1, 2, 1, 28],
  [],
  ['FECHA', 46357, 46358, 46372],
  ['Promesas', 0, 1, 2],
  ['Cierres', 1, 1, 1],
  ['Desistidas', 0, 0, 1],
]
const withCol0 = (rows) => rows.map((r) => [null, ...r])

describe('Informe de Ventas · lectura de la hoja Resumen', () => {
  it('lee totales, tipos, proyectos y la serie diaria hasta la fecha del informe', () => {
    const p = V.parse(book({ Reporte: [['x']], Resumen: withCol0(resumen()) }), '26.12.16_Informe_Ventas.xlsm')
    assert.equal(p.corteSugerido, '2026-12-15')
    const r = plain(p.rows)
    const mes = r.find((x) => x.t === 'mes')
    assert.deepEqual([mes.ini, mes.ven, mes.prom, mes.fin], [100, 40, 2, 58])
    const dia = r.find((x) => x.t === 'dia')
    assert.equal(dia.ini, null)
    assert.equal(dia.prom, 1)
    assert.deepEqual(r.filter((x) => x.t === 'viv').map((x) => x.nombre), ['VIVIENDAS', 'NO VIVIENDAS'])
    assert.deepEqual(r.filter((x) => x.t === 'tipo').map((x) => x.nombre), ['Departamento', 'Estacionamiento'])
    assert.equal(r.find((x) => x.nombre === 'Estacionamiento').nota, '(*) nota estac.')
    assert.deepEqual(r.filter((x) => x.t === 'proy').map((x) => x.nombre), ['PROYECTO A', 'PROYECTO B'])
    assert.equal(r.find((x) => x.t === 'totviv').fin, 28)
    // el 16-12 (posterior a la fecha del informe) no entra al gráfico
    assert.deepEqual(r.filter((x) => x.t === 'serie').map((x) => x.fecha), ['2026-12-01', '2026-12-02'])
  })
  it('sin fecha en la hoja usa la del nombre AA.MM.DD', () => {
    const p = V.parse(book({ Resumen: withCol0(resumen().slice(1)) }), '26.12.16_Informe_Ventas.xlsm')
    assert.equal(p.corteSugerido, '2026-12-16')
  })
  it('avisa si falta la hoja o los encabezados', () => {
    assert.throws(() => V.parse(book({ Hoja1: [['a']] }), 'x.xlsx'), /hoja «Resumen»/)
    assert.throws(() => V.parse(book({ Resumen: [['nada']] }), 'x.xlsx'), /encabezados/)
  })
  it('la fecha del archivo se usa como fecha de corte propuesta', async () => {
    const ws = XLSX.utils.aoa_to_sheet(withCol0(resumen()))
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Resumen')
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
    const p = await MDA.upload.readFiles(V, [{ name: '26.12.16_Informe_Ventas.xlsm', arrayBuffer: async () => bytes }])
    assert.equal(p.corte, '2026-12-15')
  })
  it('el informe se dibuja con las tablas y gráficos', () => {
    const p = V.parse(book({ Resumen: withCol0(resumen()) }), 'x.xlsm')
    const html = V.report.render({ rows: p.rows, meta: { corte: '2026-12-15', cargado: '2026-12-16T10:00:00Z', extra: { fecha: '2026-12-15' } } }, V.report.init())
    for (const t of ['Resumen del mes', 'Avance de Ventas', 'Gestión comercial del mes', 'Avance de ventas por proyecto', 'Stock por tipo de unidad', 'Por tipo de unidad', 'Detalle viviendas'])
      assert.ok(html.includes('<span>' + t + '</span>'), t)
    assert.ok(html.includes('<svg class="ch"'))
  })
  it('no tiene base de datos (solo informe)', () => {
    assert.equal(V.base, undefined)
    assert.equal(V.upload, 'single')
  })
})

describe('Informe de Ventas · cifras de control (26.12.16)', { skip: !sample('26.12.16_Informe_Ventas.xlsm') }, () => {
  it('coincide con la hoja Resumen', () => {
    const p = V.parse(loadSample('26.12.16_Informe_Ventas.xlsm'), '26.12.16_Informe_Ventas.xlsm')
    const r = plain(p.rows)
    assert.equal(p.corteSugerido, '2026-12-15')
    const m = r.find((x) => x.t === 'mes')
    assert.deepEqual([m.ini, m.ven, m.res, m.pre, m.fin], [1040, 509, 5, 9, 531])
    assert.equal(r.filter((x) => x.t === 'proy').length, 4)
    assert.equal(r.find((x) => x.t === 'totviv').fin, 308)
    assert.equal(r.filter((x) => x.t === 'serie').length, 15)
  })
})
