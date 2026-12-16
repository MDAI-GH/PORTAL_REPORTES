import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { book, loadSample, MDA, mod, plain, sample } from './helpers.mjs'

const M = mod('cuentas-relacionadas')
const { pivot, sumAccount } = M.calc
const { buildDataset } = MDA.upload
const FILES = ['110712_al_14.12.xlsx', '210502_al_14.12.xlsx', '210503_al_14.12.xlsx']
const H = ['CuentaContable', 'RUT', 'ClienteProveedor', 'Documento', 'NumDocumento', 'FechaEmision', 'FechaVencimiento', 'U. Negocio', 'Debe', 'Haber', 'Saldo']
const mk = (cta, saldo) => book({ 'Cuenta corriente': [H, [cta, '1-9', 'CP', 'AJ', 1, '01/01/2026', '01/01/2026', 'UN', 0, 0, saldo], ['', '', '', '', '', '', '', '', '', 'Total: ', saldo]] })

describe('Cuentas Relacionadas · carga por cuenta', () => {
  it('detecta la cuenta por CuentaContable o por el nombre del archivo', () => {
    assert.equal(M.parse(mk('210502', -5), 'x.xlsx').account, '210502')
    assert.equal(M.parse(mk('', -5), '210503_al_14.12.xlsx').account, '210503')
  })
  it('cada archivo reemplaza solo su cuenta', () => {
    const a = M.parse(mk('110712', 100), 'a')
    const b = M.parse(mk('210502', -40), 'b')
    const first = buildDataset(M, { modId: M.id, corte: '2026-12-14', items: [{ name: 'a', parsed: a }, { name: 'b', parsed: b }] }, { corte: '2026-12-14', usuario: 'x', prev: null, accounts: ['110712', '210502'] })
    const c = M.parse(mk('210502', -10), 'c')
    const second = buildDataset(M, { modId: M.id, corte: '2026-12-15', items: [{ name: 'c', parsed: c }] }, { corte: '2026-12-15', usuario: 'x', prev: first, accounts: ['210502'] })
    assert.equal(sumAccount(second.rows, '110712'), 100)
    assert.equal(sumAccount(second.rows, '210502'), -10)
    assert.equal(second.meta.extra.cuentas['110712'].corte, '2026-12-14')
    assert.equal(second.meta.extra.cuentas['210502'].corte, '2026-12-15')
    assert.equal(M.stamp(second.meta).ok, false) // falta la 210503
  })
})

describe('Cuentas Relacionadas · cifras de control', { skip: FILES.some((f) => !sample(f)) }, () => {
  it('2.530 documentos; 110712, 210502, 210503 y posición neta', () => {
    const parsed = FILES.map((f) => M.parse(loadSample(f), f))
    assert.deepEqual(
      plain(parsed.map((p) => p.account)),
      ['110712', '210502', '210503'],
    )
    const ds = buildDataset(M, { modId: M.id, corte: '2026-12-14', items: parsed.map((p, i) => ({ name: FILES[i], parsed: p })) }, { corte: '2026-12-14', usuario: 'x', prev: null, accounts: ['110712', '210502', '210503'] })
    assert.equal(ds.rows.length, 2530)
    const { total } = pivot(ds.rows, 'un')
    assert.equal(total['110712'], 10930903459)
    assert.equal(total['210502'], -8479595236)
    assert.equal(total['210503'], -6565166360)
    assert.equal(total.t, -4113858137)
    assert.equal(pivot(ds.rows, 'cp').total.t, -4113858137)
    assert.equal(M.stamp(ds.meta).ok, true)
    assert.match(M.report.render(ds, M.report.init()), /-\$4\.113\.858\.137/)
  })
})
