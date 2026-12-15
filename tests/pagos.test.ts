import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { totales } from '../src/modules/pagos/calc'
import { parsePagos } from '../src/modules/pagos/parser'
import { book, loadSample, round, sample } from './helpers'

const FILE = 'Registro_Pagos_v1.xlsx'
const H = ['EMPRESA', 'RUT EMPRESA', 'FIRMAS', 'PROVEEDOR', 'RUT PROVEEDOR', 'N° DOCUMENTO', 'MONTO A PAGAR', 'FECHA PAGO', 'GLOSA', 'ESTADO', 'COMENTARIO', 'UF FECHA', 'MONTO UF']
const pad = (r: unknown[]) => [null, null, ...r]

describe('Pagos · limpieza', () => {
  const wb = book({
    'Informe Pago': [[], [null, null, 'REGISTRO DE PAGOS'], [], [], pad(H),
      pad(['Mda Gestion Spa', '76754384-0', 'MDA', 'Prov', '1-9', 1, 1000, 46370, 'pago proveedores', 'pagado', '', 40000, null]),
      pad(['MDA GESTION SPA', '76754384-0', 'MDA', 'Prov', '1-9', 2, 2000, 46370, 'PAGO PROVEEDORES', 'PENDIENTE', '', 40000, 0.05]),
      pad(['Mda Gestion Spa', '76754384-0', 'MDA', 'Prov', '1-9', 3, 500, 46370, 'PAGO X', 'ANULADO', '', 40000, null]),
    ],
  })
  const { rows } = parsePagos(wb)
  it('nombre más frecuente por RUT, glosa y estado en mayúsculas, UF calculada', () => {
    expect(new Set(rows.map((r) => r.emp))).toEqual(new Set(['Mda Gestion Spa']))
    expect(rows[0].glosa).toBe('PAGO PROVEEDORES')
    expect(rows[0].est).toBe('PAGADO')
    expect(rows[0].uf).toBe(0.025)
    expect(rows[1].uf).toBe(0.05)
    expect(rows[0].fp).toBe('2026-12-14')
  })
  it('otros estados se agrupan aparte', () => {
    const t = totales(rows, 'clp')
    expect([t.pag, t.pen, t.otr, t.t]).toEqual([1000, 2000, 500, 3500])
  })
})

/*
 * Cifras de control del enunciado (3.156 registros; total $36.624.341.490; pagado $36.616.108.700;
 * 10 pendientes por $8.232.790) corresponden a una versión anterior del Registro de Pagos.
 * El archivo de muestras/ entregado es posterior (pagos hasta el 17-12-2026), por eso aquí se
 * concilia contra una suma independiente de la hoja “Informe Pago” y se fijan sus cifras.
 */
describe.skipIf(!sample(FILE))('Pagos · cifras de control (' + FILE + ')', () => {
  const wb = sample(FILE) ? loadSample(FILE) : null
  it('cuadra con la suma directa de la hoja', () => {
    const { rows } = parsePagos(wb!)
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb!.Sheets['Informe Pago'], { header: 1, raw: true, defval: null })
    const data = grid.slice(5).filter((r) => r && r[2] && r[3])
    const sum = data.reduce((s, r) => s + (r[8] as number), 0)
    expect(rows.length).toBe(data.length)
    const t = totales(rows, 'clp')
    expect(round(t.t)).toBe(round(sum))
    expect(round(t.pag + t.pen + t.otr)).toBe(round(t.t))
  })
  it('cifras del archivo entregado: 3.170 registros; 15 pendientes', () => {
    const { rows } = parsePagos(wb!)
    const t = totales(rows, 'clp')
    expect(rows).toHaveLength(3170)
    expect(rows.filter((r) => r.est === 'PENDIENTE')).toHaveLength(15)
    expect(round(t.t)).toBe(37338070171)
    expect(round(t.pen)).toBe(round(rows.filter((r) => r.est === 'PENDIENTE').reduce((s, r) => s + r.monto, 0)))
    expect(t.otr).toBe(0)
    // el total pendiente cuadra con la celda “TOTAL REGISTRADO” de la misma hoja
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb!.Sheets['Informe Pago'], { header: 1, raw: true, defval: null })
    const reg = grid.find((r) => r && r.includes('TOTAL REGISTRADO'))!
    expect(round(t.pen)).toBe(reg[reg.indexOf('TOTAL REGISTRADO') + 1])
  })
})
