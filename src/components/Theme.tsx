import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

const read = (k: string): Theme | null => {
  try {
    const t = localStorage.getItem(k)
    return t === 'dark' || t === 'light' ? t : null
  } catch {
    return null
  }
}

/** Tema claro/oscuro recordado por usuario (localStorage). */
export function useTheme(userId: string | undefined): [Theme, (t: Theme) => void] {
  const sys: Theme = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  const [t, setT] = useState<Theme>(() => read('mda-theme:last') || sys)
  useEffect(() => {
    if (userId) {
      const saved = read('mda-theme:' + userId)
      if (saved) setT(saved)
    }
  }, [userId])
  useEffect(() => {
    document.documentElement.dataset.theme = t
  }, [t])
  const set = (x: Theme) => {
    setT(x)
    try {
      localStorage.setItem('mda-theme:last', x)
      if (userId) localStorage.setItem('mda-theme:' + userId, x)
    } catch {
      /* sin almacenamiento */
    }
  }
  return [t, set]
}

export function ThemeSwitch({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) {
  return (
    <div className="theme" role="group" aria-label="Tema">
      <button type="button" aria-pressed={theme === 'dark'} className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z" fill="#F6C343" stroke="#D99A1E" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
        Oscuro
      </button>
      <button type="button" aria-pressed={theme === 'light'} className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>
        <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
          <g stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round">
            <path d="M12 1.8v2.6M12 19.6v2.6M4.8 4.8l1.8 1.8M17.4 17.4l1.8 1.8M1.8 12h2.6M19.6 12h2.6M4.8 19.2l1.8-1.8M17.4 6.6l1.8-1.8" />
          </g>
          <circle cx="12" cy="12" r="5" fill="#FBBF24" stroke="#F59E0B" strokeWidth="1.2" />
        </svg>
        Claro
      </button>
    </div>
  )
}
