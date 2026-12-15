import { describe, expect, it } from 'vitest'
import { book } from '../../tests/helpers'
import { findTable, num, ParseError, toIso } from './excel'
import { guessCorte } from './fechaCorte'
import { fecha, money, pct, uf, usd, varPct } from './format'

describe('formatos es-CL', () => {
  it('pesos, UF, USD y fechas', () => {
    expect(money(1234567)).toBe('$1.234.567')
    expect(money(-1234)).toBe('-$1.234')
    expect(money(0.4)).toBe('$0')
    expect(uf(1234.561)).toBe('UF 1.234,56')
    expect(usd(1234)).toBe('US$ 1.234')
    expect(fecha('2026-12-14')).toBe('14/12/2026')
    expect(pct(1, 4)).toBe('25 %')
    expect(varPct(-266695295 + 2346407015, 2346407015)).toBe('-11,4 %')
  })
})

describe('lectura de celdas', () => {
  it('fechas seriales y texto', () => {
    expect(toIso(46370)).toBe('2026-12-14')
    expect(toIso('02/03/2026')).toBe('2026-03-02')
    expect(toIso('')).toBe('')
  })
  it('números chilenos', () => {
    expect(num('$1.234.567')).toBe(1234567)
    expect(num('1.234,5')).toBe(1234.5)
    expect(num(-9990)).toBe(-9990)
    expect(num('')).toBe(0)
  })
})

describe('fecha de corte desde el nombre', () => {
  const hoy = new Date(2026, 11, 15)
  it('dd.mm del año actual', () => expect(guessCorte('Informe_Proveedores_14.12.xlsx', hoy)).toBe('2026-12-14'))
  it('mes y año → último día', () => expect(guessCorte('11._Informe_de_Cierre_Saldos_Noviembre_2026.xlsx', hoy)).toBe('2026-11-30'))
  it('cuentas', () => expect(guessCorte('210502_al_14.12.xlsx', hoy)).toBe('2026-12-14'))
  it('versiones no son fechas', () => expect(guessCorte('Contratos_Ltda_V4.1.xlsm', hoy)).toBe('2026-12-15'))
  it('sin fecha → hoy', () => expect(guessCorte('Registro_Pagos_v1.xlsx', hoy)).toBe('2026-12-15'))
})

describe('búsqueda de encabezados', () => {
  const wb = book({ Hoja: [[], ['Título'], [], [null, ' rut ', 'Saldo', 'Nombre  X'], [null, '1-9', -5, 'a'], [null, null, -5, 'Total']] })
  it('encuentra la fila sin importar mayúsculas ni espacios', () => {
    const t = findTable(wb, ['RUT', 'saldo', 'nombre x'])
    expect(t.headerRow).toBe(3)
    expect(t.rows[0]).toMatchObject({ rut: '1-9', saldo: -5 })
  })
  it('dice qué columnas faltan', () => {
    expect(() => findTable(wb, ['RUT', 'Empresa'])).toThrow(ParseError)
    expect(() => findTable(wb, ['RUT', 'Empresa'])).toThrow(/Faltan: Empresa/)
  })
})
