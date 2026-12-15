import { useCallback, useEffect, useRef, useState } from 'react'
import { BaseView, baseKey, type BaseState } from './components/BaseView'
import { Login } from './components/Login'
import { Sidebar } from './components/Sidebar'
import { ThemeSwitch, useTheme } from './components/Theme'
import { toast, ToastHost } from './components/Toast'
import { UploadDialog } from './components/UploadDialog'
import { fecha, fechaHora, int } from './lib/format'
import { getPersisted, setPersisted } from './lib/store'
import { buildDataset, isExcel, readFiles, type Pending } from './lib/upload'
import { labelOf, MODS, MODULES, sectionOf } from './modules/registry'
import type { Dataset, Filters, ModuleDef } from './modules/types'
import { localStorageAdapter } from './storage/local'
import { currentUser, supabase, supabaseAdapter } from './storage/supabase'
import type { Storage, User } from './storage/types'

type Slot = { status: 'loading' | 'empty' | 'ready' | 'error'; data?: Dataset<unknown> }

function parseHash(): { id: string; tab: 'inf' | 'base' } {
  const h = decodeURIComponent(location.hash.slice(1))
  const isBase = h.endsWith('-base')
  const id = isBase ? h.slice(0, -5) : h
  return { id: labelOf(id) ? id : 'dashboard', tab: isBase ? 'base' : 'inf' }
}

const LOCAL_USER: User = { id: 'local', email: '', nombre: 'Usuario local', rol: 'editor' }

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(supabase ? undefined : LOCAL_USER)
  const [storage] = useState<Storage>(() => (supabase ? supabaseAdapter(supabase) : localStorageAdapter()))
  const [route, setRoute] = useState(parseHash)
  const [slots, setSlots] = useState<Record<string, Slot>>(() => Object.fromEntries(MODULES.map((m) => [m.id, { status: 'loading' as const }])))
  const [pending, setPending] = useState<Pending | null>(null)
  const [drag, setDrag] = useState(false)
  const [theme, setTheme] = useTheme(user?.id)
  const dragN = useRef(0)

  // ---------- sesión ----------
  useEffect(() => {
    if (!supabase) return
    const sb = supabase
    const refresh = () => currentUser(sb).then(setUser, () => setUser(null))
    refresh()
    const { data } = sb.auth.onAuthStateChange(() => refresh())
    return () => data.subscription.unsubscribe()
  }, [])

  // ---------- carga de bases ----------
  const loadModule = useCallback(
    async (id: string, meta: Dataset<unknown>['meta']) => {
      try {
        const rows = await storage.loadRows(id)
        setSlots((s) => ({ ...s, [id]: { status: 'ready', data: { rows, meta } } }))
      } catch {
        setSlots((s) => ({ ...s, [id]: { status: 'error' } }))
        toast('No se pudo leer la base guardada de ' + labelOf(id) + '.')
      }
    },
    [storage],
  )
  useEffect(() => {
    if (!user) return
    let off = () => {}
    storage
      .loadAllMeta()
      .then((all) => {
        for (const m of MODULES) {
          if (all[m.id]) loadModule(m.id, all[m.id])
          else setSlots((s) => ({ ...s, [m.id]: { status: 'empty' } }))
        }
        off = storage.subscribe((id, meta) => {
          if (!MODS[id]) return
          setSlots((s) => {
            if (s[id]?.data?.meta.version !== meta.version) loadModule(id, meta)
            return s
          })
        })
      })
      .catch(() => {
        setSlots(Object.fromEntries(MODULES.map((m) => [m.id, { status: 'error' as const }])))
        toast('No se pudo conectar con el almacenamiento compartido.')
      })
    return () => off()
  }, [user, storage, loadModule])

  // ---------- rutas ----------
  useEffect(() => {
    const on = () => {
      setRoute(parseHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const mod: ModuleDef | undefined = MODS[route.id]
  const slot = mod ? slots[mod.id] : undefined
  const canEdit = user?.rol === 'editor'

  const setTab = (tab: 'inf' | 'base') => {
    history.replaceState(null, '', '#' + route.id + (tab === 'base' ? '-base' : ''))
    setRoute({ ...route, tab })
  }
  const goBase = (f: Filters) => {
    if (!mod) return
    const prev = getPersisted<BaseState>(baseKey(mod.id))
    const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v))
    setPersisted<BaseState>(baseKey(mod.id), { f: clean, sort: prev?.sort || mod.base.defaultSort, page: 0 })
    location.hash = '#' + mod.id + '-base'
  }

  // ---------- archivos ----------
  const fileInput = useRef<HTMLInputElement>(null)
  const handleFiles = async (list: File[]) => {
    if (!mod) return toast('Abre primero el informe al que corresponde el archivo.')
    if (!canEdit) return toast('Solo los usuarios con rol editor pueden cargar bases.')
    const files = list.filter(isExcel)
    if (!files.length) return toast('Usa archivos Excel (.xlsx o .xlsm).')
    if (mod.upload === 'single' && files.length > 1) toast('Este informe usa un solo archivo: se tomará ' + files[0].name)
    try {
      setPending(await readFiles(mod, files))
    } catch (e) {
      toast(e instanceof Error ? e.message : 'No se pudo leer el archivo.')
    }
  }
  const save = async (corte: string, accounts?: string[]) => {
    if (!pending || !user) return
    const m = MODS[pending.modId]
    const prev = slots[m.id]?.data || null
    const ds = buildDataset(m, pending, { corte, usuario: user.nombre, prev, accounts })
    await storage.save(m.id, ds.rows, ds.meta)
    setSlots((s) => ({ ...s, [m.id]: { status: 'ready', data: ds } }))
    setPending(null)
    toast(storage.kind === 'supabase' ? 'Base guardada. Todo el equipo verá esta versión.' : 'Base guardada en este navegador (modo local, sin Supabase configurado).')
  }

  // arrastrar y soltar en cualquier parte de la página del informe
  useEffect(() => {
    const isFiles = (e: DragEvent) => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files')
    const enter = (e: DragEvent) => {
      if (!mod || !isFiles(e)) return
      e.preventDefault()
      dragN.current++
      setDrag(true)
    }
    const over = (e: DragEvent) => {
      if (mod && isFiles(e)) {
        e.preventDefault()
        e.dataTransfer!.dropEffect = 'copy'
      }
    }
    const leave = (e: DragEvent) => {
      if (!isFiles(e)) return
      dragN.current = Math.max(0, dragN.current - 1)
      if (!dragN.current) setDrag(false)
    }
    const drop = (e: DragEvent) => {
      dragN.current = 0
      setDrag(false)
      if (!isFiles(e)) return
      e.preventDefault()
      handleFiles([...e.dataTransfer!.files])
    }
    document.addEventListener('dragenter', enter)
    document.addEventListener('dragover', over)
    document.addEventListener('dragleave', leave)
    document.addEventListener('drop', drop)
    return () => {
      document.removeEventListener('dragenter', enter)
      document.removeEventListener('dragover', over)
      document.removeEventListener('drop', drop)
      document.removeEventListener('dragleave', leave)
    }
  })

  if (user === undefined) return <div className="boot">Cargando…</div>
  if (user === null) return <Login theme={theme} setTheme={setTheme} />

  const sec = sectionOf(route.id)
  const title = route.id === 'dashboard' ? 'Dashboard General' : labelOf(route.id)
  const multi = mod && mod.upload !== 'single'
  const stamp = (() => {
    if (!mod || !slot) return null
    const meta = slot.data?.meta
    if (!meta)
      return { ok: false, text: slot.status === 'loading' ? 'Cargando base…' : slot.status === 'error' ? 'No se pudo leer la base' : 'Sin base cargada' }
    if (mod.stamp) return mod.stamp(meta)
    return {
      ok: true,
      text: (
        <>
          Última actualización: <b>corte {fecha(meta.corte)}</b> · cargada {fechaHora(meta.cargado)} · {int(meta.n)} registros
        </>
      ),
    }
  })()

  return (
    <div id="app">
      <a className="skip" href="#contenido">
        Saltar al contenido
      </a>
      <Sidebar active={route.id} />
      <main>
        <div className="topbar">
          <ThemeSwitch theme={theme} setTheme={setTheme} />
          <div className="who" title={user.email}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
            <span>{user.nombre}</span>
            {supabase && (
              <button className="link" type="button" onClick={() => supabase!.auth.signOut()}>
                Salir
              </button>
            )}
          </div>
        </div>
        <header className="hdr">
          <div>
            <nav className="crumb" aria-label="Migas">
              {route.id === 'dashboard' ? 'Inicio' : 'Inicio / ' + sec!.sec.charAt(0) + sec!.sec.slice(1).toLowerCase()}
            </nav>
            <h1>{title}</h1>
          </div>
          {mod && (
            <div className="hdr-right">
              {stamp && (
                <div className="stamp">
                  <span className={'dot' + (stamp.ok ? '' : ' off')} aria-hidden="true" />
                  <span>{stamp.text}</span>
                </div>
              )}
              <button
                className="btn pri"
                type="button"
                disabled={!canEdit}
                title={canEdit ? undefined : 'Solo los usuarios con rol editor pueden cargar bases'}
                onClick={() => {
                  fileInput.current!.multiple = !!multi
                  fileInput.current!.click()
                }}
              >
                <UploadIcon />
                Cargar base actualizada
              </button>
            </div>
          )}
        </header>
        {mod && (
          <div className="tabs" role="tablist" aria-label="Vistas del informe">
            <button role="tab" type="button" aria-selected={route.tab === 'inf'} className={route.tab === 'inf' ? 'on' : ''} onClick={() => setTab('inf')}>
              Informes
            </button>
            <button role="tab" type="button" aria-selected={route.tab === 'base'} className={route.tab === 'base' ? 'on' : ''} onClick={() => setTab('base')}>
              Base de datos
            </button>
          </div>
        )}
        <div id="contenido">
          {route.id === 'dashboard' ? (
            <Dashboard />
          ) : !mod ? (
            <div className="wrap">
              <div className="card empty">
                <h2>{title}</h2>
                <p>Este informe aún no está conectado. Se construirá con la misma estructura: informes y base de datos.</p>
              </div>
            </div>
          ) : slot?.status === 'ready' && slot.data && slot.data.rows.length ? (
            route.tab === 'inf' ? (
              <mod.Report key={slot.data.meta.version} data={slot.data} goBase={goBase} />
            ) : (
              <BaseView key={slot.data.meta.version} mod={mod} data={slot.data} />
            )
          ) : (
            <div className="wrap">
              <div className="card empty">
                <h2>{slot?.status === 'loading' ? 'Cargando…' : 'Aún no hay base de ' + title!.toLowerCase()}</h2>
                <p>{mod.hint}</p>
                {canEdit ? (
                  <>
                    <p>Arrastra {multi ? 'los archivos' : 'el archivo'} a esta página o usa el botón “Cargar base actualizada”. Te pediremos la fecha de corte.</p>
                    <button className="btn pri" type="button" onClick={() => fileInput.current?.click()}>
                      Elegir {multi ? 'archivos' : 'archivo'}
                    </button>
                  </>
                ) : (
                  <p>Pide a un usuario editor que cargue la base.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
      <input
        ref={fileInput}
        type="file"
        accept=".xlsx,.xlsm,.xls"
        hidden
        onChange={(e) => {
          const fl = [...(e.target.files || [])]
          e.target.value = ''
          handleFiles(fl)
        }}
      />
      {drag && mod && (
        <div className="drop" aria-hidden="true">
          <div>
            <UploadIcon size={44} />
            <b>
              {mod.upload === 'history'
                ? 'Suelta aquí uno o varios informes de ' + mod.label
                : mod.upload === 'accounts'
                  ? 'Suelta aquí los Excel de ' + mod.label + ' (uno, dos o los tres)'
                  : 'Suelta aquí el Excel de ' + mod.label}
            </b>
          </div>
        </div>
      )}
      {pending && <UploadDialog mod={MODS[pending.modId]} pending={pending} onCancel={() => setPending(null)} onSave={save} />}
      <ToastHost />
    </div>
  )
}

function UploadIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 15V3m0 0L8 7m4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
    </svg>
  )
}

function Dashboard() {
  return (
    <div className="wrap">
      <div className="card empty">
        <h2>Dashboard en construcción</h2>
        <p>Aquí irán los indicadores principales de Tesorería, Contabilidad y Finanzas. Mientras tanto, revisa los módulos disponibles.</p>
        <div className="row-c">
          {MODULES.map((m, i) => (
            <a key={m.id} className={'btn' + (i === 0 ? ' pri' : '')} href={'#' + m.id}>
              {m.label}
            </a>
          ))}
        </div>
      </div>
    </div>
  )
}
