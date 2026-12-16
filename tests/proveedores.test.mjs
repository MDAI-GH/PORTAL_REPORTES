import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { book, loadSample, MDA, mod, plain, sample } from './helpers.mjs'

const M = mod('proveedores')
const { tramo, tramoAnt, sumar, terceros, situaciones, aging, detectAccount } = M.calc
const CORTE = '2026-12-16'
const H = ['CuentaContable', 'RUT', 'ClienteProveedor', 'Documento', 'NumDocumento', 'FechaEmision', 'FechaVencimiento', 'Debe', 'Haber', 'Saldo', 'Empresa']
const r = (cta, rut, saldo, emp = 'E1', fe = '2026-10-01', fv = '2026-11-01') => ({ cta, rut, prov: 'T' + rut, emp, saldo, fe, fv, debe: 0, haber: 0 })

describe('Análisis Proveedores · reglas', () => {
  it('ahora está en Contabilidad con el nombre Análisis Proveedores y 4 cuentas', () => {
    assert.equal(M.label, 'Análisis Proveedores')
    assert.equal(M.section, 'CONTABILIDAD')
    assert.equal(M.upload, 'accounts')
    assert.deepEqual(Object.keys(M.accounts).sort(), ['110702', '110707', '210302', '210401'])
  })
  it('tramos de deuda (vencimiento) y de anticipos (desde emisión)', () => {
    assert.equal(tramo(0), 'pv')
    assert.equal(tramo(null), 'pv')
    assert.equal(tramo(30), 'b30')
    assert.equal(tramo(91), 'b90p')
    assert.equal(tramoAnt(-2), 'b30')
    assert.equal(tramoAnt(45), 'b60')
    assert.equal(tramoAnt(120), 'b90p')
  })
  it('detecta la cuenta por CuentaContable o, si no, por el nombre del archivo', () => {
    assert.equal(detectAccount([{ cta: '110707' }], 'x.xlsx'), '110707')
    assert.equal(detectAccount([{ cta: '' }], '210302_honorarios_al_16-12.xlsx'), '210302')
    assert.equal(detectAccount([{ cta: '' }], 'otro.xlsx'), '')
  })
  it('deuda neta = deuda − anticipos, por naturaleza', () => {
    const t = sumar([r('210401', '1-9', -1000), r('210401', '1-9', 100), r('110702', '1-9', 300), r('210302', '2-7', -50), r('110707', '2-7', 20)])
    assert.equal(t['210401'], 900)
    assert.equal(t['110702'], 300)
    assert.equal(t.prov, 600)
    assert.equal(t.hon, 30)
    assert.equal(t.neto, 630)
    assert.equal(t.deuda, 950)
    assert.equal(t.ant, 320)
  })
  it('situaciones: por aplicar, sin documento, revisar clasificación, saldo a favor y solo deuda', () => {
    const z = { 210401: 0, 110702: 0, 210302: 0, 110707: 0 }
    const s = (v) => plain(situaciones({ ...z, ...v, deuda: (v['210401'] || 0) + (v['210302'] || 0) }))
    assert.deepEqual(s({ 210401: 100, 110702: 40 }).sit, ['cruzar'])
    assert.deepEqual(s({ 110702: 40 }).sit, ['sindoc'])
    assert.equal(s({ 110702: 40 }).monto.sindoc.prov, 40)
    // anticipo de proveedores pero el tercero emite boletas de honorarios
    const rc = s({ 110702: 40, 210302: 70 })
    assert.deepEqual(rc.sit, ['reclas'])
    assert.equal(rc.monto.reclas.prov, 40)
    assert.deepEqual(s({ 210401: -30 }).sit, ['favor'])
    assert.deepEqual(s({ 210302: 500 }).sit, ['ok'])
  })
  it('un anticipo solo rebaja la deuda del mismo tercero en la misma empresa', () => {
    const t = terceros([r('210401', '1-9', -1000, 'E1'), r('110702', '1-9', 300, 'E2')])
    assert.equal(t.length, 2)
    assert.deepEqual(plain(t.find((a) => a.emp === 'E2').sit), ['sindoc'])
    assert.deepEqual(plain(t.find((a) => a.emp === 'E1').sit), ['ok'])
  })
  it('antigüedad: anticipos desde la emisión, deuda según la base elegida', () => {
    const ag = aging([r('110702', '1-9', 50, 'E1', '2026-08-01', '2026-08-01'), r('210401', '1-9', -10, 'E1', '2026-12-01', '2026-12-31')], CORTE, 'venc')
    assert.equal(ag['110702'].b90p, 50)
    assert.equal(ag['210401'].pv, 10)
  })
  it('lee el Excel, ignora la fila Total y cada archivo reemplaza solo su cuenta', () => {
    const wb = book({
      'Cuenta corriente': [
        H,
        ['210401', '1-9', 'A', 'FCEE', 1, '01/10/2026', '01/11/2026', 0, 100, -100, 'E1'],
        ['210401', '1-9', 'A', 'NCE', 2, '01/10/2026', '01/11/2026', 30, 0, 30, 'E1'],
        ['', '', '', '', '', '', '', '', 'Total: ', -70, ''],
      ],
    })
    const p1 = M.parse(wb, 'a.xlsx')
    assert.equal(p1.rows.length, 2)
    assert.equal(p1.account, '210401')
    const ant = M.parse(book({ Hoja1: [H, [110702, '1-9', 'A', 'ANTPR', 5, '01/09/2026', '01/09/2026', 40, 0, 40, 'E1']] }), 'b.xlsx')
    assert.equal(ant.account, '110702')
    let ds = MDA.upload.buildDataset(M, { items: [{ name: 'a.xlsx', parsed: p1 }] }, { corte: CORTE, usuario: 'u', prev: null, accounts: ['210401'] })
    ds = MDA.upload.buildDataset(M, { items: [{ name: 'b.xlsx', parsed: ant }] }, { corte: CORTE, usuario: 'u', prev: ds, accounts: ['110702'] })
    assert.equal(ds.rows.length, 3)
    assert.equal(sumar(ds.rows).prov, 30)
    assert.deepEqual(Object.keys(ds.meta.extra.cuentas).sort(), ['110702', '210401'])
    assert.equal(M.stamp(ds.meta).ok, false)
    const html = M.report.render(ds, M.report.init())
    assert.match(html, /Falta cargar/)
  })
})

const FILES = { 210401: '210401_al_16-12.xlsx', 110702: '110702_al_16-12.xlsx', 210302: '210302_honorarios_al_16-12.xlsx', 110707: '110707_al_16-12.xlsx' }
const haveAll = Object.values(FILES).every(sample)

describe('Análisis Proveedores · cifras de control (archivos al 16-12)', { skip: !haveAll }, () => {
  const load = () => {
    let ds = null
    for (const [cta, f] of Object.entries(FILES)) {
      const parsed = M.parse(loadSample(f), f)
      assert.equal(parsed.account, cta, f)
      ds = MDA.upload.buildDataset(M, { items: [{ name: f, parsed }] }, { corte: CORTE, usuario: 'u', prev: ds, accounts: [cta] })
    }
    return ds
  }
  it('cada cuenta cuadra con su Excel y la deuda neta es $2.561.883.122', () => {
    const ds = load()
    const t = sumar(ds.rows)
    assert.equal(ds.rows.length, 1272)
    assert.equal(t['210401'], 5138578710)
    assert.equal(t['110702'], 2606215792)
    assert.equal(t['210302'], 42255067)
    assert.equal(t['110707'], 12734863)
    assert.equal(t.neto, 2561883122)
    assert.equal(M.stamp(ds.meta).ok, true)
    const ag = aging(ds.rows, CORTE, 'venc')
    const s = (a) => a.pv + a.b30 + a.b60 + a.b90 + a.b90p
    for (const c of Object.keys(FILES)) assert.equal(Math.round(s(ag[c])), Math.round(t[c]), c)
  })
  it('detecta 3 anticipos de proveedores que corresponden a terceros de honorarios', () => {
    const ter = terceros(load().rows)
    const rc = ter.filter((a) => a.sit.includes('reclas'))
    assert.equal(rc.length, 3)
    assert.equal(rc.reduce((s, a) => s + a.monto.reclas.prov, 0), 246965)
  })
  it('el informe se dibuja en todas las vistas', () => {
    const ds = load()
    const html = M.report.render(ds, M.report.init())
    assert.match(html, /\$2\.561\.883\.122/)
    assert.doesNotMatch(html, /Falta cargar/)
    // gráficos arriba; las tablas de análisis (tercero y empresa) al final
    const at = (t) => html.indexOf('<span>' + t + '</span>')
    for (const t of ['Cobertura de la deuda con anticipos', 'Estado de los anticipos entregados', 'Mayores deudas netas por tercero', 'Anticipos sin documento: a quién pedirlo', 'Deuda neta por empresa']) {
      assert.ok(at(t) > 0 && at(t) < at('Análisis por tercero'), t)
    }
    assert.ok(at('Análisis por tercero') < at('Neteo por empresa'))
    assert.ok(at('Antigüedad de los anticipos') < at('Análisis por tercero'))
    assert.match(html, /\$1\.704\.128\.505/) // anticipos por aplicar
    for (const u of [{ ver: 'prov' }, { ver: 'hon', sit: 'sindoc' }, { sit: 'reclas', order: 'az' }, { emp: 'MDA GESTION SpA', base: 'emi' }]) {
      assert.ok(M.report.render(ds, { ...M.report.init(), ...u }).length > 1000)
    }
  })
})
