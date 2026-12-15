import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { MDA, book } from './helpers.mjs'

const { F, X } = MDA

describe('formatos es-CL', () => {
  it('pesos, UF, USD y fechas', () => {
    assert.equal(F.money(1234567), '$1.234.567')
    assert.equal(F.money(-1234), '-$1.234')
    assert.equal(F.money(0.4), '$0')
    assert.equal(F.uf(1234.561), 'UF 1.234,56')
    assert.equal(F.usd(1234), 'US$ 1.234')
    assert.equal(F.fecha('2026-12-14'), '14/12/2026')
    assert.equal(F.pct(1, 4), '25 %')
    assert.equal(F.varPct(-266695295 + 2346407015, 2346407015), '-11,4 %')
    assert.equal(F.mesCorto('2026-11'), 'nov-2026')
    assert.equal(F.mesLargo('2026-11'), 'Noviembre 2026')
  })
})

describe('lectura de celdas', () => {
  it('fechas seriales y texto', () => {
    assert.equal(X.toIso(46370), '2026-12-14')
    assert.equal(X.toIso('02/03/2026'), '2026-03-02')
    assert.equal(X.toIso(''), '')
  })
  it('números chilenos', () => {
    assert.equal(X.num('$1.234.567'), 1234567)
    assert.equal(X.num('1.234,5'), 1234.5)
    assert.equal(X.num(-9990), -9990)
    assert.equal(X.num('(1.000)'), -1000)
    assert.equal(X.num(''), 0)
  })
})

describe('fecha de corte desde el nombre', () => {
  const hoy = new Date(2026, 11, 15)
  it('dd.mm del año actual', () => assert.equal(MDA.guessCorte('Informe_Proveedores_14.12.xlsx', hoy), '2026-12-14'))
  it('mes y año → último día', () => assert.equal(MDA.guessCorte('11._Informe_de_Cierre_Saldos_Noviembre_2026.xlsx', hoy), '2026-11-30'))
  it('cuentas', () => assert.equal(MDA.guessCorte('210502_al_14.12.xlsx', hoy), '2026-12-14'))
  it('versiones no son fechas', () => assert.equal(MDA.guessCorte('Contratos_Ltda_V4.1.xlsm', hoy), '2026-12-15'))
  it('sin fecha → hoy', () => assert.equal(MDA.guessCorte('Registro_Pagos_v1.xlsx', hoy), '2026-12-15'))
})

describe('búsqueda de encabezados', () => {
  const wb = book({ Hoja: [[], ['Título'], [], [null, ' rut ', 'Saldo', 'Nombre  X'], [null, '1-9', -5, 'a'], [null, null, -5, 'Total']] })
  it('encuentra la fila sin importar mayúsculas ni espacios', () => {
    const t = X.findTable(wb, ['RUT', 'saldo', 'nombre x'])
    assert.equal(t.headerRow, 3)
    assert.equal(t.rows[0].rut, '1-9')
    assert.equal(t.rows[0].saldo, -5)
  })
  it('dice qué columnas faltan', () => {
    assert.throws(() => X.findTable(wb, ['RUT', 'Empresa']), X.ParseError)
    assert.throws(() => X.findTable(wb, ['RUT', 'Empresa']), /Faltan: Empresa/)
  })
})

describe('HTML seguro', () => {
  it('escapa texto de los Excel', () => assert.equal(MDA.U.esc('<b>"A&B"</b>'), '&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;'))
})
