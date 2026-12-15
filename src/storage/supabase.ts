import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { ModuleMeta } from '../modules/types'
import { toBlocks, type Storage, type User } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null

/**
 * Tablas (ver supabase/migrations):
 *  - reportes_metadata(modulo pk, meta jsonb, version, cargado_en, cargado_por)
 *  - reportes_bloques(modulo, idx, filas jsonb)
 * El guardado usa la función guardar_base() que reemplaza todo en una transacción
 * y verifica que el usuario tenga rol "editor".
 */
export function supabaseAdapter(sb: SupabaseClient): Storage {
  return {
    kind: 'supabase',
    async loadAllMeta() {
      const { data, error } = await sb.from('reportes_metadata').select('modulo, meta')
      if (error) throw error
      return Object.fromEntries((data || []).map((d) => [d.modulo, d.meta as ModuleMeta]))
    },
    async loadRows(modulo) {
      const rows: unknown[] = []
      const page = 20
      for (let from = 0; ; from += page) {
        const { data, error } = await sb
          .from('reportes_bloques')
          .select('idx, filas')
          .eq('modulo', modulo)
          .order('idx')
          .range(from, from + page - 1)
        if (error) throw error
        for (const b of data || []) rows.push(...(b.filas as unknown[]))
        if (!data || data.length < page) break
      }
      return rows
    },
    async save(modulo, rows, meta) {
      const { error } = await sb.rpc('guardar_base', { p_modulo: modulo, p_meta: meta, p_bloques: toBlocks(rows) })
      if (error) throw new Error(error.message)
    },
    subscribe(cb) {
      const ch = sb
        .channel('reportes_metadata')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'reportes_metadata' }, (p) => {
          const n = p.new as { modulo?: string; meta?: ModuleMeta }
          if (n && n.modulo && n.meta) cb(n.modulo, n.meta)
        })
        .subscribe()
      return () => {
        sb.removeChannel(ch)
      }
    },
  }
}

export async function currentUser(sb: SupabaseClient): Promise<User | null> {
  const { data } = await sb.auth.getUser()
  const u = data.user
  if (!u) return null
  const { data: p } = await sb.from('perfiles').select('nombre, rol').eq('id', u.id).maybeSingle()
  return {
    id: u.id,
    email: u.email || '',
    nombre: (p?.nombre as string) || (u.user_metadata?.full_name as string) || u.email || 'Usuario',
    rol: p?.rol === 'editor' ? 'editor' : 'lector',
  }
}
