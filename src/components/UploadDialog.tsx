import { useEffect, useRef, useState } from 'react'
import type { Pending } from '../lib/upload'
import type { ModuleDef } from '../modules/types'

/** Diálogo de confirmación de carga: resumen, cuentas (si aplica) y fecha de corte obligatoria. */
export function UploadDialog({ mod, pending, onCancel, onSave }: { mod: ModuleDef; pending: Pending; onCancel: () => void; onSave: (corte: string, accounts?: string[]) => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [corte, setCorte] = useState(pending.corte)
  const [accs, setAccs] = useState<string[]>(() => pending.items.map((i) => i.parsed.account || ''))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    const onCancelEv = (e: Event) => {
      e.preventDefault()
      if (!busy) onCancel()
    }
    d.addEventListener('cancel', onCancelEv)
    return () => d.removeEventListener('cancel', onCancelEv)
  }, [busy, onCancel])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!corte) return setErr('Indica la fecha de corte.')
    if (mod.upload === 'accounts') {
      if (accs.some((a) => !a)) return setErr('Elige la cuenta de cada archivo.')
      if (new Set(accs).size !== accs.length) return setErr('Hay dos archivos para la misma cuenta.')
    }
    setErr('')
    setBusy(true)
    try {
      await onSave(corte, mod.upload === 'accounts' ? accs : undefined)
    } catch (x) {
      setErr('No se pudo guardar: ' + (x instanceof Error ? x.message : String(x)))
      setBusy(false)
    }
  }

  const info =
    mod.upload === 'accounts'
      ? 'Confirma la cuenta de cada archivo. Las cuentas que no subas ahora se mantienen como están.'
      : mod.upload === 'history'
        ? 'Los meses ' + (pending.items.length > 1 ? 'de los archivos' : 'del archivo') + ' se agregan al histórico; si un mes ya existe, prevalece el archivo cuyo último mes es más reciente.'
        : null

  return (
    <dialog ref={ref} className="dlg" aria-labelledby="dlg-t">
      <form onSubmit={submit}>
        <h3 id="dlg-t">Cargar base de {mod.label}</h3>
        {info && <p>{info}</p>}
        <div className="files">
          {pending.items.map((it, i) => (
            <div className="fileRow" key={it.name}>
              <div>
                <b>{it.name}</b>
                <span>{it.parsed.resumen}</span>
              </div>
              {mod.upload === 'accounts' && mod.accounts && (
                <select aria-label={'Cuenta de ' + it.name} value={accs[i]} onChange={(e) => setAccs(accs.map((a, j) => (j === i ? e.target.value : a)))}>
                  <option value="">Elegir cuenta…</option>
                  {Object.entries(mod.accounts).map(([k, v]) => (
                    <option key={k} value={k}>
                      {k} · {v}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>
        <label className="field">
          Fecha de corte de la información
          <input type="date" required value={corte} onChange={(e) => setCorte(e.target.value)} />
        </label>
        <p>Se usa para calcular vencimientos y aparece como “Última actualización”.</p>
        {err && (
          <p className="err" role="alert">
            {err}
          </p>
        )}
        <div className="row">
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn pri" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar base'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
