import type { FC, ReactNode } from 'react'
import type { WorkBook } from '../lib/excel'

export type SectionId = 'PRINCIPAL' | 'TESORERÍA' | 'CONTABILIDAD' | 'FINANZAS'

/** Cómo se cargan los archivos del módulo. */
export type UploadMode =
  /** Un archivo reemplaza toda la base. */
  | 'single'
  /** 1..n archivos, cada uno corresponde a una cuenta y reemplaza solo esa cuenta. */
  | 'accounts'
  /** 1..n archivos que se acumulan en un histórico. */
  | 'history'

/** Metadatos guardados por módulo (tabla `metadata`). */
export interface ModuleMeta {
  /** Fecha de corte aaaa-mm-dd */
  corte: string
  /** Nombre(s) de archivo */
  archivo: string
  /** Fecha/hora de carga (ISO) */
  cargado: string
  /** Usuario que cargó */
  usuario: string
  /** N° de registros */
  n: number
  /** Versión (timestamp) para detectar cambios */
  version: number
  /** Datos extra propios del módulo */
  extra?: Record<string, unknown>
}

export interface Dataset<R> {
  rows: R[]
  meta: ModuleMeta
}

/** Resultado de leer un archivo. */
export interface ParsedFile<R> {
  rows: R[]
  /** Resumen para el diálogo: n° de registros y total principal. */
  resumen: string
  /** Cuenta detectada (modo 'accounts'). */
  account?: string
  /** Datos extra (p. ej. UF y dólar del mes en Cierre de Saldos). */
  extra?: Record<string, unknown>
  /** Fecha de corte sugerida por el contenido (opcional). */
  corteSugerido?: string
}

export type Filters = Record<string, string>

export type FilterDef<R> =
  | { type: 'select'; name: string; label: string; flex?: string; options: (rows: R[]) => Array<[string, string]> }
  | { type: 'text'; name: string; label: string; flex?: string; placeholder?: string; suggest?: (r: R) => string }
  | { type: 'choice'; name: string; label: string; flex?: string; choices: Array<[string, string]> }
  | { type: 'date' | 'month'; name: string; label: string; flex?: string }

export interface ColumnDef<R> {
  key: string
  label: string
  /** Columna numérica: alinea a la derecha y ordena como número. */
  num?: boolean
  /** Celda personalizada. */
  cell?: (r: R) => ReactNode
  /** Valor para "Copiar a Excel" y para ordenar (por defecto r[key]). */
  value?: (r: R) => string | number | null | undefined
  /** Permite varias líneas. */
  wrap?: boolean
}

export interface BaseDef<R> {
  filters: FilterDef<R>[]
  /** Preparación de filas antes de filtrar (campos calculados con la fecha de corte). */
  prep?: (rows: R[], meta: ModuleMeta) => R[]
  match: (r: R, f: Filters) => boolean
  columns: ColumnDef<R>[]
  /** Conteo y total del filtro: “349 documentos · deuda $3.469.980.946” */
  count: (rows: R[]) => string
  minWidth: number
  defaultSort: { key: string; dir: 1 | -1 }
}

export interface ReportProps<R> {
  data: Dataset<R>
  /** Abre la base ya filtrada. */
  goBase: (f: Filters) => void
}

export interface ModuleDef<R = any> {
  id: string
  label: string
  section: SectionId
  /** Ayuda cuando aún no hay base. */
  hint: string
  upload: UploadMode
  /** Cuentas posibles (modo 'accounts'): código → nombre. */
  accounts?: Record<string, string>
  /** Lee un libro de Excel. Lanza ParseError con un mensaje claro si falta algo. */
  parse: (wb: WorkBook, fileName: string) => ParsedFile<R>
  /** Modo 'accounts': cuenta de una fila y fila con cuenta asignada. */
  accountOf?: (r: R) => string
  withAccount?: (r: R, account: string) => R
  /** Modo 'history': combina lo guardado con lo nuevo. */
  merge?: (old: R[], add: R[]) => R[]
  /** Datos extra a guardar en metadata. */
  extraMeta?: (rows: R[], parsed: ParsedFile<R>[], ctx: { prev: ModuleMeta | null; corte: string; cargado: string; accounts?: string[]; files: string[] }) => Record<string, unknown>
  /** Leyenda de última actualización personalizada. */
  stamp?: (meta: ModuleMeta) => { ok: boolean; text: ReactNode }
  Report: FC<ReportProps<R>>
  base: BaseDef<R>
}
