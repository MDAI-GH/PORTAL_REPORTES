import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { book, loadSample, MDA, mod, plain, round, sample } from './helpers.mjs'

const M = mod('cierre-saldos')
const { bancoNormalizado, mergeHistorico, sinMovimiento, sumMes, conv } = M.calc
const { buildDataset } = MDA.upload
const FILE = '11._Informe_de_Cierre_Saldos_Noviembre_2026.xlsx'

describe('Cierre de Saldos · transformación', () => {
  it('normaliza bancos', () => {
    assert.equal(bancoNormalizado('Banco Santander 1'), 'Banco Santander')
    assert.equal(bancoNormalizado('Banco Santander USD'), 'Banco Santander')
    assert.equal(bancoNormalizado('Banco Itau'), 'Banco Itaú')
    assert.equal(bancoNormalizado('Banco Chile'), 'Banco de Chile')
    assert.equal(bancoNormalizado('Banco BCI '), 'Banco BCI')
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
    UF: [
      ['DIA', 'UF'],
      [46022, 39000],
      [46053, 39100],
      [46054, 39200],
      [46081, 39300],
    ],
  })
  const p = M.parse(wb)
  it('formato largo; celdas vacías no son cero; un título no es una fila de datos', () => {
    assert.deepEqual(
      plain(p.rows.filter((r) => r.rut === '2-7' && r.cta === '22').map((r) => r.mes)),
      ['2026-02', '2026-03'],
    )
    const r = p.rows.find((x) => x.rut === '1-9')
    assert.equal(r.g, 'Gestora')
    assert.equal(r.emp, 'EMP UNO')
    assert.equal(r.ban, 'Banco Santander')
    assert.equal(p.rows.filter((x) => x.g === 'Inmobiliaria').length, 5)
    assert.equal(p.fc, '2026-03')
  })
  it('UF de cierre = último valor del mes', () => {
    assert.equal(p.ind['2026-01'].uf, 39100) // 31-01-2026
    assert.equal(p.ind['2026-02'].uf, 39300)
  })
  it('histórico: prevalece el archivo cuyo último mes es más reciente', () => {
    const r = (mes, saldo, fc, cta = '1') => ({ mes, g: 'Gestora', rut: '1', emp: 'E', ent: 'B', ban: 'B', cta, saldo, fc })
    const old = [r('2026-01', 1, '2026-02'), r('2026-02', 2, '2026-02'), r('2026-02', 9, '2026-02', '2')]
    const nuevo = [r('2026-02', 3, '2026-03'), r('2026-03', 4, '2026-03')]
    const m = mergeHistorico(old, nuevo)
    assert.deepEqual(
      plain(m.map((x) => [x.mes, x.saldo])),
      [
        ['2026-01', 1],
        ['2026-02', 3],
        ['2026-03', 4],
      ],
    )
    const m2 = mergeHistorico(m, [r('2026-02', 7, '2026-02')])
    assert.equal(m2.find((x) => x.mes === '2026-02').saldo, 3)
  })
  it('cuentas sin movimiento', () => {
    assert.equal(sinMovimiento(p.rows, ['2026-01', '2026-02', '2026-03'], '2026-03').length, 0)
  })
})

describe('Cierre de Saldos · cifras de control (' + FILE + ')', { skip: !sample(FILE) }, () => {
  const p = sample(FILE) ? M.parse(loadSample(FILE), FILE) : null
  it('noviembre 2026: total, gestoras, inmobiliarias, UF, USD y variación vs octubre', () => {
    const rows = p.rows
    assert.equal(p.fc, '2026-11')
    assert.equal(sumMes(rows, '2026-11'), 2079711720)
    assert.equal(sumMes(rows, '2026-11', (r) => r.g === 'Gestora'), 92448125)
    assert.equal(sumMes(rows, '2026-11', (r) => r.g === 'Inmobiliaria'), 1987263595)
    assert.deepEqual(plain(p.ind['2026-11']), { uf: 41439.89, usd: 1033.62 })
    assert.equal(round(conv(2079711720, '2026-11', 'uf', p.ind), 2), 50186.23)
    assert.equal(round(conv(2079711720, '2026-11', 'usd', p.ind)), 2012066)
    const v = sumMes(rows, '2026-11') - sumMes(rows, '2026-10')
    assert.equal(v, -266695295)
    assert.equal(round((v / sumMes(rows, '2026-10')) * 100, 1), -11.4)
    assert.equal(sumMes(rows, '2026-08'), 3347663884)
  })
  it('histórico ene-2026 a nov-2026 (11 meses) y fecha de corte sugerida', () => {
    const ds = buildDataset(M, { modId: M.id, corte: '2026-11-30', items: [{ name: FILE, parsed: p }] }, { corte: '2026-11-30', usuario: 'x', prev: null })
    assert.equal(ds.meta.extra.meses.length, 11)
    assert.equal(ds.meta.extra.meses[0], '2026-01')
    assert.equal(Object.keys(ds.meta.extra.ind).length, 11)
    const again = buildDataset(M, { modId: M.id, corte: '2026-11-30', items: [{ name: FILE, parsed: p }] }, { corte: '2026-11-30', usuario: 'x', prev: ds })
    assert.equal(again.rows.length, ds.rows.length)
    assert.match(M.stamp(ds.meta).html, /Noviembre 2026.*ene-2026 a nov-2026 \(11 meses\)/)
    const html = M.report.render(ds, M.report.init())
    assert.match(html, /\$2\.079\.711\.720/)
  })
})
