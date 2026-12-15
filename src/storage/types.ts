import type { ModuleMeta } from '../modules/types'

export interface User {
  id: string
  email: string
  nombre: string
  rol: 'lector' | 'editor'
}

/**
 * Almacenamiento compartido de las bases. Hay dos implementaciones:
 * - Supabase (compartido por todo el equipo)
 * - Local (IndexedDB del navegador), para desarrollo o si no hay Supabase configurado.
 */
export interface Storage {
  kind: 'supabase' | 'local'
  /** Metadatos de todos los módulos con base cargada. */
  loadAllMeta(): Promise<Record<string, ModuleMeta>>
  /** Filas del módulo. */
  loadRows(modulo: string): Promise<unknown[]>
  /** Reemplaza la base del módulo (filas + metadata) en una sola operación. */
  save(modulo: string, rows: unknown[], meta: ModuleMeta): Promise<void>
  /** Avisa cuando otro usuario guarda una base nueva. Devuelve la función para desuscribirse. */
  subscribe(cb: (modulo: string, meta: ModuleMeta) => void): () => void
}

/** Filas por bloque al guardar (JSONB en bloques). */
export const BLOCK_SIZE = 500

export function toBlocks<T>(rows: T[], size = BLOCK_SIZE): T[][] {
  const out: T[][] = []
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size))
  return out
}
