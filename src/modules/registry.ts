import type { ModuleDef, SectionId } from './types'
import { cierreSaldos } from './cierre-saldos'
import { cuentasRelacionadas } from './cuentas-relacionadas'
import { facturacion } from './facturacion'
import { pagos } from './pagos'
import { proveedores } from './proveedores'

/**
 * Módulos disponibles. Para agregar un informe nuevo: crear su carpeta en src/modules
 * (parser, filtros, columnas de la base y vista de informes), exportar un ModuleDef
 * y agregarlo aquí. El ítem del menú con el mismo id deja de mostrar “Pronto”.
 */
export const MODULES: ModuleDef[] = [proveedores, pagos, cuentasRelacionadas, facturacion, cierreSaldos]

export const MODS: Record<string, ModuleDef> = Object.fromEntries(MODULES.map((m) => [m.id, m]))

export const MENU: Array<{ sec: SectionId; items: Array<[string, string]> }> = [
  { sec: 'PRINCIPAL', items: [['dashboard', 'Dashboard']] },
  {
    sec: 'TESORERÍA',
    items: [
      ['pagos', 'Pagos'],
      ['proveedores', 'Proveedores'],
      ['notas-cobro', 'Notas de Cobro'],
      ['facturacion', 'Facturación y Cobranza'],
      ['cierre-saldos', 'Cierre de Saldos'],
    ],
  },
  {
    sec: 'CONTABILIDAD',
    items: [
      ['cuentas-relacionadas', 'Cuentas Relacionadas'],
      ['anticipo', 'Anticipo'],
      ['aportes', 'Aportes'],
      ['clientes', 'Clientes'],
    ],
  },
  {
    sec: 'FINANZAS',
    items: [
      ['maestro-deuda', 'Maestro Deuda'],
      ['garantias', 'Garantías'],
      ['balance', 'Balance Inmobiliario'],
      ['flujo', 'Flujo Trimestral (UF - $)'],
    ],
  },
]

export const sectionOf = (id: string) => MENU.find((s) => s.items.some((i) => i[0] === id))
export const labelOf = (id: string) => sectionOf(id)?.items.find((i) => i[0] === id)?.[1]
