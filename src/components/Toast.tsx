import { useEffect, useState } from 'react'

type Listener = (t: string) => void
const listeners = new Set<Listener>()

/** Muestra un aviso breve abajo a la derecha. */
export function toast(text: string) {
  listeners.forEach((l) => l(text))
}

export function ToastHost() {
  const [t, setT] = useState('')
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const l: Listener = (x) => {
      setT(x)
      clearTimeout(timer)
      timer = setTimeout(() => setT(''), 5000)
    }
    listeners.add(l)
    return () => {
      listeners.delete(l)
      clearTimeout(timer)
    }
  }, [])
  return (
    <div className="toast" role="status" aria-live="polite" hidden={!t}>
      {t}
    </div>
  )
}
