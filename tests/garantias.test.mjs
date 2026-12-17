import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { MDA, book, plain, sample, loadSample } from './helpers.mjs'

const G = MDA.MODS.garantias
const HEAD = ['INMOBILIARIA', 'PROYECTO', 'GARANTIA', 'DOCUMENTO', 'EMPRESA', 'NUMERO', 'ASEGURADO', 'MONTO UF', 'COSTO', 'INICIO', 'VCTO', 'TASA', 'dias', 'ESTATUS', 'OBS.', 'DOC']
const L = (proy, gar, emp, num, monto, vcto, est, obs = '') => ['Inm ' + proy, proy, gar, 'POLIZA', emp, num, 'Serviu', monto, 10, '2024-01-01', vcto, null, null, est, obs, '']
const hoja = () => [
  ['Informe Garantías'],
  ['VIGENTES'],
  HEAD,
  L('Puerto Horizonte Ii', 'CREDITO DE ENLACE', 'Hdi', '54611', 79500, '2026-01-17', 'No'),
  L('Puerto Horizonte II', 'CREDITO DE ENLACE', 'Hdi', '54611', 35700, '2026-11-05', 'No', 'Renovación'),
  L('Puerto Horizonte II', 'CREDITO DE ENLACE', 'Hdi', '54611', 10500, '2027-05-04', 'Vigente', 'Endoso'),
  L('Sendero', 'FIEL CUMPLIMIENTO', 'Santander', 'VARIOS', 12000, '2027-05-03', 'Vigente'),
  L('Cumbres', 'FIEL CUMPLIMIENTO', 'Avla', 'VARIOS', 300, '2026-03-21', 'No'),
  [null, null, null, null, null, null, null, 22500],
  [],
  ['EN GESTION'],
  ['INMOBILIARIA', 'PROYECTO', 'OBJETIVO', 'DOCUMENTO', 'ASEGURADO', 'MONTO UF', 'INICIO', 'VCTO', 'TASA', 'Años', 'COSTO', '$'],
  ['Pilpilen', 'Parque Boldo', 'V EN VERDE', 'POLIZA', 'Serviu', 144479.6, '2020-11-22', '2026-11-05', 0.02, 3, 8668.776, 353686060.8],
]

describe('Garantías · lectura e historial de endosos', () => {
  const p = G.parse(book({ POLIZAS: hoja() }), '12.-_Informe_Garantías_2026.xlsx')
  const r = plain(p.rows)
  it('lee la tabla hasta la fila de total y la tabla EN GESTION', () => {
    assert.equal(r.filter((x) => x.t === 'pol').length, 5)
    const g = r.filter((x) => x.t === 'gest')
    assert.equal(g.length, 1)
    assert.equal(g[0].gar, 'V EN VERDE')
    assert.equal(g[0].monto, 144479.6)
  })
  it('las líneas con el mismo número son endosos de una garantía; solo la última es vigente', () => {
    const h = r.filter((x) => x.num === '54611')
    assert.deepEqual(h.map((x) => x.endoso + '/' + x.endosos), ['1/3', '2/3', '3/3'])
    assert.deepEqual(h.map((x) => x.vig), [false, false, true])
    assert.equal(new Set(h.map((x) => x.gid)).size, 1)
    // la escritura del proyecto se unifica con la de la línea vigente
    assert.deepEqual([...new Set(h.map((x) => x.proy))], ['Puerto Horizonte II'])
  })
  it('un número genérico (VARIOS) no junta garantías de distintos proyectos', () => {
    const v = r.filter((x) => x.num === 'VARIOS')
    assert.equal(new Set(v.map((x) => x.gid)).size, 2)
    assert.ok(v.every((x) => x.endosos === 1))
  })
  it('fechas y montos', () => {
    const x = r.find((x) => x.vig && x.num === '54611')
    assert.equal(x.vcto, '2027-05-04')
    assert.equal(x.monto, 10500)
    assert.equal(x.costo, 10)
  })
  it('el informe muestra lo vigente; la base, todo el historial', () => {
    const html = G.report.render({ rows: p.rows, meta: { corte: '2026-12-16', cargado: '2026-12-16T10:00:00Z' } }, G.report.init())
    for (const t of ['Monto vigente por tipo de garantía', 'Calendario de vencimientos', 'Monto liberado con endosos', 'Garantías vigentes', 'Resumen por proyecto y garantía', 'Garantías en gestión'])
      assert.ok(html.includes('<span>' + t + '</span>'), t)
    assert.ok(html.includes('22.500'))
    assert.equal(G.base.prep(p.rows).length, 5)
  })
  it('avisa si no encuentra la tabla', () => {
    assert.throws(() => G.parse(book({ Hoja1: [['x']] }), 'x.xlsx'), /tabla de garantías/)
  })
})

const S = '12.-_Informe_Garantías_2026.xlsx'
describe('Garantías · cifras de control (Informe 2026)', { skip: !sample(S) }, () => {
  it('coincide con las tablas dinámicas del Excel', () => {
    const r = plain(G.parse(loadSample(S), S).rows)
    const pol = r.filter((x) => x.t === 'pol')
    const v = pol.filter((x) => x.vig)
    const sum = (a) => a.reduce((s, x) => s + x.monto, 0)
    assert.equal(pol.length, 66)
    assert.equal(v.length, 9)
    assert.equal(sum(v), 87530)
    assert.equal(sum(v.filter((x) => x.gar === 'CREDITO DE ENLACE')), 74100)
    assert.equal(sum(v.filter((x) => x.gar === 'FIEL CUMPLIMIENTO')), 13430)
    assert.equal(sum(v.filter((x) => x.emp === 'Avla')), 44340)
    assert.equal(sum(r.filter((x) => x.t === 'gest')), 352179.6)
    assert.equal(pol[0].fila, 8)
  })
})
