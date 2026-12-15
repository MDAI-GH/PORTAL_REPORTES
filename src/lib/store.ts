import { useCallback, useState } from 'react'

/** Estado de UI que sobrevive al cambiar de pestaña o de informe (en memoria). */
const mem = new Map<string, unknown>()

export function usePersisted<T>(key: string, init: T | (() => T)): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => {
    if (mem.has(key)) return mem.get(key) as T
    const x = typeof init === 'function' ? (init as () => T)() : init
    mem.set(key, x)
    return x
  })
  const set = useCallback(
    (n: T | ((p: T) => T)) =>
      setV((p) => {
        const x = typeof n === 'function' ? (n as (p: T) => T)(p) : n
        mem.set(key, x)
        return x
      }),
    [key],
  )
  return [v, set]
}

export function setPersisted<T>(key: string, v: T) {
  mem.set(key, v)
}
export function getPersisted<T>(key: string): T | undefined {
  return mem.get(key) as T | undefined
}
