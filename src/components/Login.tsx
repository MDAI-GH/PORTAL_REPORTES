import { useState } from 'react'
import { supabase } from '../storage/supabase'
import { ThemeSwitch, type Theme } from './Theme'

const dominio = (import.meta.env.VITE_DOMINIO_CORREO as string | undefined)?.trim().toLowerCase()

/** Inicio de sesión con enlace mágico al correo corporativo (Supabase Auth). */
export function Login({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) {
  const [email, setEmail] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    const em = email.trim().toLowerCase()
    if (dominio && !em.endsWith('@' + dominio)) return setErr(`Usa tu correo corporativo @${dominio}.`)
    setBusy(true)
    const { error } = await supabase!.auth.signInWithOtp({ email: em, options: { emailRedirectTo: location.origin + location.pathname } })
    setBusy(false)
    if (error) setErr('No se pudo enviar el enlace: ' + error.message)
    else setMsg(`Te enviamos un enlace de acceso a ${em}. Ábrelo desde este equipo.`)
  }
  return (
    <div className="login">
      <div className="login-top">
        <ThemeSwitch theme={theme} setTheme={setTheme} />
      </div>
      <form className="card login-card" onSubmit={send}>
        <div className="login-brand">
          <img src="./logo-mda-blanco.png" alt="MDA Inmobiliaria" width={150} height={56} />
        </div>
        <h1>Portal de Reportes</h1>
        <p className="mute">Administración &amp; Finanzas · ingresa con tu correo corporativo.</p>
        {msg ? (
          <p role="status">{msg}</p>
        ) : (
          <>
            <label className="field">
              Correo
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={dominio ? 'nombre@' + dominio : 'nombre@empresa.cl'} />
            </label>
            {err && (
              <p className="err" role="alert">
                {err}
              </p>
            )}
            <button className="btn pri" type="submit" disabled={busy}>
              {busy ? 'Enviando…' : 'Enviar enlace de acceso'}
            </button>
          </>
        )}
      </form>
    </div>
  )
}
