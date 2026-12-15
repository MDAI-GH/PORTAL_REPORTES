import type { ModuleMeta } from '../modules/types'
import type { Storage } from './types'

/** Almacenamiento local en IndexedDB (solo este navegador). */
const DB = 'portal-reportes-mda'
const STORE = 'bases'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const req = fn(t.objectStore(STORE))
    t.oncomplete = () => resolve(req.result)
    t.onerror = () => reject(t.error)
  })
}

export function localStorageAdapter(): Storage {
  const listeners = new Set<(m: string, meta: ModuleMeta) => void>()
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(DB) : null
  channel?.addEventListener('message', (e) => listeners.forEach((cb) => cb(e.data.modulo, e.data.meta)))
  return {
    kind: 'local',
    async loadAllMeta() {
      const all = (await tx('readonly', (s) => s.get('__meta'))) as Record<string, ModuleMeta> | undefined
      return all || {}
    },
    async loadRows(modulo) {
      return ((await tx('readonly', (s) => s.get('rows:' + modulo))) as unknown[]) || []
    },
    async save(modulo, rows, meta) {
      const all = ((await tx('readonly', (s) => s.get('__meta'))) as Record<string, ModuleMeta>) || {}
      await tx('readwrite', (s) => s.put(rows, 'rows:' + modulo))
      await tx('readwrite', (s) => s.put({ ...all, [modulo]: meta }, '__meta'))
      channel?.postMessage({ modulo, meta })
    },
    subscribe(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
  }
}
