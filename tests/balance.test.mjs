import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { book, loadSample, MDA, MUESTRAS, mod, plain } from './helpers.mjs'

const M = mod('balance')
const { mesDesdeNombre, totalMes, flujo, enObra } = M.calc

/** Hoja con el formato del Balance (3 filas de encabezado con celdas combinadas). */
function hoja(socios, proyectos) {
  const g = ['', 'PROYECTOS']
  const t = ['', 'Nombre Proyecto', 'Inmobiliaria', 'RUT', 'Estructura Societaria', ...socios.slice(1).map(() => '')]
  const s = ['', '', '', '', ...socios]
  const cols = [
    ['Estado Proyecto', ''],
    ['Avance Fisico de Obra', '%'],
    ['Avance Financiero Obra', '%'],
    ['Deuda Vigente', 'UF'],
    ['Deuda Terreno', 'UF'],
    ['Deuda Construcción', 'UF'],
    ['Promesadas netas', 'Un.'],
    ['', 'UF (IVA Incl.)'],
    ['Escrituradas', 'Un.'],
    ['', 'UF (IVA Incl.)'],
    ['Ventas totales', 'Un.'],
    ['', 'UF (IVA Incl.)'],
  ]
  for (const [a, b] of cols) {
    g.push('')
    t.push(a)
    s.push(b)
  }
  return [[], g, t, s, ...proyectos]
}

describe('Balance Inmobiliario · lectura', () => {
  it('está en Finanzas y acumula cierres mensuales', () => {
    assert.equal(M.section, 'FINANZAS')
    assert.equal(M.upload, 'history')
    assert.equal(M.label, 'Balance Inmobiliario')
  })
  it('toma el mes del nombre del archivo', () => {
    assert.equal(mesDesdeNombre('2026_11_Balance_Inmobiliario_MDA_Bancos.xlsx'), '2026-11')
    assert.equal(mesDesdeNombre('2026_06_Balance_Inmobiliario_MDA_Bancos_v0.xlsx'), '2026-06')
    assert.equal(mesDesdeNombre('Balance noviembre 2025.xlsx'), '2025-11')
    assert.equal(mesDesdeNombre('Balance.xlsx'), '')
  })
  it('lee por encabezado: un socio nuevo desplaza columnas sin romper la lectura', () => {
    const fila = (socios, extra) => ['', 'P1', 'Inm', '1-9', ...socios, 'Construcción', 0.4, 0.5, 100, 40, 60, 3, 300, 7, 700, 10, 1000, ...extra]
    const mk = (socios, vals) => {
      const aoa = hoja(socios, [fila(vals, [])])
      return book({ 'Balance Inmobiliario': aoa })
    }
    const a = M.parse(mk(['A', 'B'], [0.5, 0.5]), '2026_01_x.xlsx')
    const b = M.parse(mk(['A', 'B', 'C'], [0.5, 0.25, 0.25]), '2026_02_x.xlsx')
    for (const p of [a, b]) {
      const r = p.rows[0]
      assert.equal(r.estado, 'Construcción')
      assert.equal(r.deuda, 100)
      assert.equal(r.promUn, 3)
      assert.equal(r.escUF, 700)
      assert.equal(r.venUF, 1000)
      assert.equal(r.avFin, 0.5)
    }
    assert.deepEqual(plain(b.rows[0].soc), { A: 0.5, B: 0.25, C: 0.25 })
    assert.equal(b.rows[0].mes, '2026-02')
  })
  it('sin mes en el nombre o sin columnas clave, el error lo dice', () => {
    assert.throws(() => M.parse(book({ 'Balance Inmobiliario': hoja(['A'], [['', 'P1', 'I', '1', 1, 'x', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]]) }), 'Balance.xlsx'), /mes del cierre/)
    // sin la columna Ventas totales
    const sinVentas = hoja(['A'], [['', 'P1', 'I', '1', 1, 'x', 0, 0, 0, 0, 0, 0, 0, 0, 0]]).map((r) => r.slice(0, 15))
    assert.throws(() => M.parse(book({ 'Balance Inmobiliario': sinVentas }), '2026_01.xlsx'), /Ventas totales/)
    assert.throws(() => M.parse(book({ Hoja: [['a', 'b'], [1, 2]] }), '2026_01.xlsx'), /Nombre Proyecto/)
  })
})

const FILES = fs.existsSync(MUESTRAS) ? fs.readdirSync(MUESTRAS).filter((f) => /Balance_Inmobiliario/.test(f)).sort() : []

describe('Balance Inmobiliario · cifras de control (17 cierres jul-2025 a nov-2026)', { skip: FILES.length < 17 }, () => {
  const load = () => {
    const items = FILES.map((f) => ({ name: f, parsed: M.parse(loadSample(f), f) }))
    return MDA.upload.buildDataset(M, { items }, { corte: '2026-11-30', usuario: 'u', prev: null })
  }
  it('17 meses; el formato antiguo (sin “Grupo Arce”) se lee igual', () => {
    const ds = load()
    assert.equal(ds.meta.extra.meses.length, 17)
    assert.equal(ds.rows.length, 5 * 13 + 12 * 14)
    assert.ok(ds.meta.extra.socios.includes('Grupo Arce'))
    const t = totalMes(ds.rows, '2025-07')
    assert.equal(Math.round(t.deuda), 527377)
    assert.equal(Math.round(t.venUF), 5388651)
  })
  it('noviembre 2026: ventas UF 5.917.777, escrituradas 2.759 un., deuda UF 88.025 (terreno + construcción)', () => {
    const t = totalMes(load().rows, '2026-11')
    assert.equal(t.n, 14)
    assert.equal(Math.round(t.venUF), 5917777)
    assert.equal(t.escUn, 2759)
    assert.equal(t.promUn, 112)
    assert.equal(t.dispUn, 308)
    assert.equal(t.deuda, 88025)
    assert.equal(t.deudaTer + t.deudaCon, t.deuda)
  })
  it('flujo del mes = variación contra el cierre anterior, solo proyectos presentes en ambos', () => {
    const ds = load()
    const f = flujo(ds.rows, '2026-11', '2026-10')
    assert.equal(f.venUn, 1)
    assert.equal(f.escUn, 6)
    assert.equal(Math.round(f.escUF), 14995)
    // Pilpilén aparece en dic-2025: no suma de golpe sus ventas acumuladas
    const d = flujo(ds.rows, '2025-12', '2025-11')
    const pil = ds.rows.find((r) => r.mes === '2025-12' && r.proy === 'Pilpilén')
    assert.ok(pil)
    assert.equal(d.venUn, 18)
  })
  it('proyectos en obra y Cumbres: avance físico 6,6 % vs financiero 22,4 %', () => {
    const rs = load().rows.filter((r) => r.mes === '2026-11')
    assert.deepEqual(plain(rs.filter(enObra).map((r) => r.proy)), ['Terrazas de Uno Norte I', 'Cumbres', 'Pilpilén'])
    const c = rs.find((r) => r.proy === 'Cumbres')
    assert.equal(c.avFis, 0.0662)
    assert.equal(c.avFin, 0.224)
    assert.equal(c.ini, '2026-05-04')
  })
  it('volver a subir un mes lo reemplaza (no duplica)', () => {
    const ds = load()
    const f = FILES[FILES.length - 1]
    const again = MDA.upload.buildDataset(M, { items: [{ name: f, parsed: M.parse(loadSample(f), f) }] }, { corte: '2026-11-30', usuario: 'u', prev: ds })
    assert.equal(again.rows.length, ds.rows.length)
  })
  it('el informe se dibuja en distintas vistas y la base trae las columnas del Excel', () => {
    const ds = load()
    const html = M.report.render(ds, M.report.init())
    for (const t of ['Ventas netas y escrituras por mes', 'Deuda vigente por mes', 'Avance físico vs avance financiero de obra', 'Cuadro comparativo por proyecto']) assert.match(html, new RegExp(t))
    assert.match(html, /5\.917\.777/)
    for (const u of [{ proy: 'Cumbres' }, { mes: '2025-07' }, { mes: '2026-03', cmp: '2025-12', unit: 'un' }]) assert.ok(M.report.render(ds, { ...M.report.init(), ...u }).length > 5000)
    M.base.prep(ds.rows, ds.meta)
    const labels = M.base.columns.map((c) => c.label)
    assert.equal(labels[0], 'Mes de cierre')
    assert.ok(labels.includes('Estructura Societaria · Grupo Arce'))
    assert.ok(labels.indexOf('Deuda Vigente (UF)') < labels.indexOf('Promesadas netas (Un.)'))
    assert.equal(labels.at(-1), 'Meses Const.')
  })
})
