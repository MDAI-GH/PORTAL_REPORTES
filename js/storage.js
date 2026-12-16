/*
 * Almacenamiento compartido de las bases. Dos implementaciones con la misma interfaz:
 *  - Supabase (compartido por todo el equipo): se usa si js/config.js tiene URL y clave.
 *  - Local (IndexedDB de este navegador): modo de prueba, sin inicio de sesión.
 * Interfaz: { kind, loadAllMeta(), loadRows(modulo), save(modulo, rows, meta), subscribe(cb) }
 */
;(function (MDA) {
  const BLOCK_SIZE = 500
  const toBlocks = (rows, size = BLOCK_SIZE) => {
    const out = []
    for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size))
    return out
  }

  // ---------- IndexedDB ----------
  const DB = 'portal-reportes-mda'
  const STORE = 'bases'
  function open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  async function tx(mode, fn) {
    const db = await open()
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode)
      const req = fn(t.objectStore(STORE))
      t.oncomplete = () => resolve(req.result)
      t.onerror = () => reject(t.error)
    })
  }

  function localAdapter() {
    const listeners = new Set()
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(DB) : null
    if (channel) channel.addEventListener('message', (e) => listeners.forEach((cb) => cb(e.data.modulo, e.data.meta)))
    return {
      kind: 'local',
      async loadAllMeta() {
        return (await tx('readonly', (s) => s.get('__meta'))) || {}
      },
      async loadRows(modulo) {
        return (await tx('readonly', (s) => s.get('rows:' + modulo))) || []
      },
      async save(modulo, rows, meta) {
        const all = (await tx('readonly', (s) => s.get('__meta'))) || {}
        await tx('readwrite', (s) => s.put(rows, 'rows:' + modulo))
        await tx('readwrite', (s) => s.put({ ...all, [modulo]: meta }, '__meta'))
        if (channel) channel.postMessage({ modulo, meta })
      },
      subscribe(cb) {
        listeners.add(cb)
        return () => listeners.delete(cb)
      },
    }
  }

  // ---------- Supabase ----------
  /**
   * Tablas (ver supabase/migrations):
   *  - reportes_metadata(modulo pk, meta jsonb, version, cargado_en, cargado_por)
   *  - reportes_bloques(modulo, idx, filas jsonb)
   * El guardado usa guardar_base(), que reemplaza todo en una transacción y exige rol "editor".
   */
  function supabaseAdapter(sb) {
    return {
      kind: 'supabase',
      async loadAllMeta() {
        const { data, error } = await sb.from('reportes_metadata').select('modulo, meta')
        if (error) throw error
        return Object.fromEntries((data || []).map((d) => [d.modulo, d.meta]))
      },
      async loadRows(modulo) {
        const rows = []
        const page = 20
        for (let from = 0; ; from += page) {
          const { data, error } = await sb.from('reportes_bloques').select('idx, filas').eq('modulo', modulo).order('idx').range(from, from + page - 1)
          if (error) throw error
          for (const b of data || []) rows.push(...b.filas)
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
            const n = p.new
            if (n && n.modulo && n.meta) cb(n.modulo, n.meta)
          })
          .subscribe()
        return () => sb.removeChannel(ch)
      },
    }
  }

  async function currentUser(sb) {
    const { data } = await sb.auth.getUser()
    const u = data.user
    if (!u) return null
    const { data: p } = await sb.from('perfiles').select('nombre, rol').eq('id', u.id).maybeSingle()
    return {
      id: u.id,
      email: u.email || '',
      nombre: (p && p.nombre) || (u.user_metadata && u.user_metadata.full_name) || u.email || 'Usuario',
      rol: p && p.rol === 'editor' ? 'editor' : 'lector',
    }
  }

  /** Carga el cliente de Supabase desde CDN solo si está configurado. */
  function loadSupabase(cfg) {
    if (!cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return Promise.resolve(null)
    // PKCE: Microsoft devuelve ?code=… (no usa el # de la URL, que el portal ocupa para la navegación)
    const make = () => window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true } })
    if (window.supabase && window.supabase.createClient) return Promise.resolve(make())
    return new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'
      s.onload = () => resolve(make())
      s.onerror = () => reject(new Error('No se pudo cargar la librería de Supabase.'))
      document.head.appendChild(s)
    })
  }

  MDA.storage = { toBlocks, BLOCK_SIZE, localAdapter, supabaseAdapter, currentUser, loadSupabase }
})((window.MDA = window.MDA || {}))
