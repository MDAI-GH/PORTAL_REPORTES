/*
 * Aplicación: sesión, menú, rutas (#id y #id-base), carga de archivos, diálogo de carga,
 * arrastrar y soltar, tema claro/oscuro y conexión de eventos de los informes.
 */
;(function (MDA) {
  const { U, F, BaseView } = MDA
  const { esc } = U

  // ---------- menú ----------
  const MENU = [
    { sec: 'PRINCIPAL', items: [['dashboard', 'Dashboard']] },
    {
      sec: 'TESORERÍA',
      items: [
        ['pagos', 'Pagos'],
        ['notas-cobro', 'Notas de Cobro'],
        ['facturacion', 'Facturación y Cobranza'],
        ['cierre-saldos', 'Cierre de Saldos'],
      ],
    },
    {
      sec: 'CONTABILIDAD',
      items: [
        ['cuentas-relacionadas', 'Cuentas Relacionadas'],
        ['proveedores', 'Análisis Proveedores'],
        ['aportes', 'Aportes'],
        ['clientes', 'Clientes'],
      ],
    },
    {
      sec: 'FINANZAS',
      items: [
        ['maestro-deuda', 'Maestro Deuda'],
        ['garantias', 'Garantías'],
        ['flujo', 'Flujo Trimestral (UF - $)'],
      ],
    },
    {
      sec: 'CONTROL DE GESTIÓN',
      items: [
        ['balance', 'Balance Inmobiliario'],
        ['ventas', 'Informe de Ventas'],
      ],
    },
  ]
  const sectionOf = (id) => MENU.find((s) => s.items.some((i) => i[0] === id))
  const labelOf = (id) => {
    const s = sectionOf(id)
    const it = s && s.items.find((i) => i[0] === id)
    return it ? it[1] : undefined
  }

  // ---------- estado ----------
  const LOCAL_USER = { id: 'local', email: '', nombre: 'Usuario local', rol: 'editor' }
  const S = {
    sb: null,
    storage: null,
    user: undefined, // undefined = cargando · null = sin sesión
    route: { id: 'dashboard', tab: 'inf' },
    slots: {}, // id → { status: 'loading'|'empty'|'ready'|'error', data }
    pending: null,
    theme: 'light',
    unsub: null,
  }
  const $ = (sel) => document.querySelector(sel)
  const curMod = () => MDA.MODS[S.route.id]

  function parseHash() {
    const h = decodeURIComponent(location.hash.slice(1))
    const isBase = h.endsWith('-base')
    const id = isBase ? h.slice(0, -5) : h
    const ok = labelOf(id) ? id : 'dashboard'
    const m = MDA.MODS[ok]
    return { id: ok, tab: isBase && !(m && !m.base) ? 'base' : 'inf' }
  }

  // ---------- tema (recordado por usuario) ----------
  function readTheme(k) {
    try {
      const t = localStorage.getItem(k)
      return t === 'dark' || t === 'light' ? t : null
    } catch {
      return null
    }
  }
  function applyTheme(t) {
    S.theme = t
    document.documentElement.dataset.theme = t
  }
  function setTheme(t) {
    applyTheme(t)
    try {
      localStorage.setItem('mda-theme:last', t)
      if (S.user) localStorage.setItem('mda-theme:' + S.user.id, t)
    } catch {
      /* sin almacenamiento */
    }
    document.querySelectorAll('.theme button').forEach((b) => {
      const on = b.dataset.setTheme === t
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', on)
    })
  }
  const themeSwitch = () =>
    `<div class="theme" role="group" aria-label="Tema">
      <button type="button" data-set-theme="dark" aria-pressed="${S.theme === 'dark'}" class="${S.theme === 'dark' ? 'on' : ''}">${U.icons.moon}Oscuro</button>
      <button type="button" data-set-theme="light" aria-pressed="${S.theme === 'light'}" class="${S.theme === 'light' ? 'on' : ''}">${U.icons.sun}Claro</button>
    </div>`

  // ---------- vistas ----------
  function sidebar() {
    return `<nav class="side" aria-label="Informes">
      <div class="brand"><img src="assets/logo-mda-blanco.png" alt="MDA Inmobiliaria" width="160" height="59"><b>Portal de Reportes</b><span>Administración &amp; Finanzas</span></div>
      <div class="menu">${MENU.map(
        (s) =>
          `<div role="group" aria-labelledby="sec-${esc(s.sec)}"><div class="sec" id="sec-${esc(s.sec)}">${s.sec}</div>${s.items
            .map(
              ([id, label]) =>
                `<a href="#${id}" class="${S.route.id === id ? 'on' : ''}"${S.route.id === id ? ' aria-current="page"' : ''}>${esc(label)}${id !== 'dashboard' && !MDA.MODS[id] ? '<i>Pronto</i>' : ''}</a>`,
            )
            .join('')}</div>`,
      ).join('')}</div>
    </nav>`
  }

  function stampHtml(mod, slot) {
    if (!mod || !slot) return null
    const meta = slot.data && slot.data.meta
    if (!meta) return { ok: false, html: slot.status === 'loading' ? 'Cargando base…' : slot.status === 'error' ? 'No se pudo leer la base' : 'Sin base cargada' }
    if (mod.stamp) return mod.stamp(meta)
    return { ok: true, html: `Última actualización: <b>corte ${F.fecha(meta.corte)}</b> · cargada ${F.fechaHora(meta.cargado)} · ${F.int(meta.n)} registros` }
  }

  function dashboard() {
    return `<div class="wrap"><div class="card empty">
      <h2>Dashboard en construcción</h2>
      <p>Aquí irán los indicadores principales de Tesorería, Contabilidad, Finanzas y Control de Gestión. Mientras tanto, revisa los módulos disponibles.</p>
      <div class="row-c">${MDA.MODULES.map((m, i) => `<a class="btn${i === 0 ? ' pri' : ''}" href="#${m.id}">${esc(m.label)}</a>`).join('')}</div>
    </div></div>`
  }

  const reportState = (mod) => U.persisted('inf:' + mod.id, () => mod.report.init())

  /** Contenido de la página (lo que cambia con filtros, pestañas y datos). */
  function content() {
    const id = S.route.id
    const mod = curMod()
    if (id === 'dashboard') return dashboard()
    if (!mod)
      return `<div class="wrap"><div class="card empty"><h2>${esc(labelOf(id))}</h2><p>Este informe aún no está conectado. Se construirá con la misma estructura: informes y base de datos.</p></div></div>`
    const slot = S.slots[mod.id]
    if (slot && slot.status === 'ready' && slot.data && slot.data.rows.length) {
      try {
        return S.route.tab === 'inf' || !mod.base ? mod.report.render(slot.data, reportState(mod)) : BaseView.render(mod, slot.data)
      } catch (e) {
        console.error(e)
        return `<div class="wrap"><div class="card empty"><h2>No se pudo mostrar el informe</h2><p>${esc(e && e.message)}</p></div></div>`
      }
    }
    const canEdit = S.user && S.user.rol === 'editor'
    const multi = mod.upload !== 'single'
    const title = labelOf(id)
    return `<div class="wrap"><div class="card empty">
      <h2>${slot && slot.status === 'loading' ? 'Cargando…' : 'Aún no hay base de ' + esc(title.toLowerCase())}</h2>
      <p>${esc(mod.hint)}</p>
      ${
        canEdit
          ? `<p>Arrastra ${multi ? 'los archivos' : 'el archivo'} a esta página o usa el botón “Cargar base actualizada”. Te pediremos la fecha de corte.</p><button class="btn pri" type="button" data-pick>Elegir ${multi ? 'archivos' : 'archivo'}</button>`
          : '<p>Pide a un usuario editor que cargue la base.</p>'
      }
    </div></div>`
  }

  function renderApp() {
    const root = $('#app')
    if (S.user === undefined) {
      root.innerHTML = '<div class="boot">Cargando…</div>'
      return
    }
    if (S.user === null) return renderLogin()
    const id = S.route.id
    const mod = curMod()
    const sec = sectionOf(id)
    const title = id === 'dashboard' ? 'Dashboard General' : labelOf(id)
    const canEdit = S.user.rol === 'editor'
    const stamp = stampHtml(mod, mod && S.slots[mod.id])
    document.title = (id === 'dashboard' ? '' : title + ' · ') + 'Portal de Reportes · MDA Inmobiliaria'
    keepFocus(() => {
      root.innerHTML = `<a class="skip" href="#contenido" data-skip>Saltar al contenido</a>
      ${sidebar()}
      <main>
        <div class="topbar">${themeSwitch()}
          <div class="who" title="${esc(S.user.email)}">${U.icons.user}<span>${esc(S.user.nombre)}</span>${S.sb ? '<button class="link" type="button" data-logout>Salir</button>' : ''}</div>
        </div>
        <header class="hdr">
          <div><nav class="crumb" aria-label="Migas">${id === 'dashboard' ? 'Inicio' : 'Inicio / ' + sec.sec.charAt(0) + sec.sec.slice(1).toLowerCase()}</nav><h1>${esc(title)}</h1></div>
          ${
            mod
              ? `<div class="hdr-right">${stamp ? `<div class="stamp"><span class="dot${stamp.ok ? '' : ' off'}" aria-hidden="true"></span><span>${stamp.html}</span></div>` : ''}
                <button class="btn pri" type="button" data-pick${canEdit ? '' : ' disabled title="Solo los usuarios con rol editor pueden cargar bases"'}>${U.icons.upload()}Cargar base actualizada</button></div>`
              : ''
          }
        </header>
        ${
          mod && mod.base
            ? `<div class="tabs" role="tablist" aria-label="Vistas del informe">
                <button role="tab" type="button" data-tab="inf" aria-selected="${S.route.tab === 'inf'}" class="${S.route.tab === 'inf' ? 'on' : ''}">Informes</button>
                <button role="tab" type="button" data-tab="base" aria-selected="${S.route.tab === 'base'}" class="${S.route.tab === 'base' ? 'on' : ''}">Base de datos</button>
              </div>`
            : ''
        }
        <div id="contenido" tabindex="-1">${content()}</div>
      </main>`
    })
    const fi = $('#file')
    fi.multiple = !!(mod && mod.upload !== 'single')
  }

  /** Redibuja solo el contenido (al cambiar filtros), conservando foco, cursor y scroll de tablas. */
  function renderContent() {
    const c = $('#contenido')
    if (!c) return renderApp()
    keepFocus(() => (c.innerHTML = content()))
  }
  function renderBaseResults() {
    const c = $('#base-res')
    const mod = curMod()
    const slot = mod && S.slots[mod.id]
    if (!c || !slot || !slot.data) return renderContent()
    keepFocus(() => (c.innerHTML = BaseView.renderResults(mod, slot.data)))
  }

  /** Selector estable del elemento con foco, para recuperarlo después de redibujar. */
  function focusKey(el) {
    if (!el || el === document.body) return null
    const q = (a, v) => `[${a}="${CSS.escape(v)}"]`
    if (el.id) return '#' + CSS.escape(el.id)
    const d = el.dataset || {}
    if (d.k != null && d.v != null) return q('data-k', d.k) + q('data-v', d.v)
    if (d.sort) return q('data-sort', d.sort)
    if (d.act) return q('data-act', d.act) + (d.arg != null ? q('data-arg', d.arg) : '')
    if (d.go) return q('data-go', d.go)
    if (d.tab) return q('data-tab', d.tab)
    if (d.page) return '[data-page]' + (el.textContent.includes('Siguiente') ? ':last-of-type' : ':first-of-type')
    if (d.base) return q('data-base', d.base)
    return null
  }
  function keepFocus(fn) {
    const a = document.activeElement
    const key = focusKey(a)
    let sel = null
    try {
      if (a && typeof a.selectionStart === 'number') sel = [a.selectionStart, a.selectionEnd]
    } catch {
      /* tipos sin selección (date, month) */
    }
    const boxes = [...document.querySelectorAll('.tbox, .scroll')].map((b) => [b.scrollTop, b.scrollLeft])
    fn()
    document.querySelectorAll('.tbox, .scroll').forEach((b, i) => {
      if (boxes[i]) [b.scrollTop, b.scrollLeft] = boxes[i]
    })
    if (!key) return
    const el = document.querySelector(key)
    if (!el) return
    el.focus({ preventScroll: true })
    if (sel)
      try {
        el.setSelectionRange(sel[0], sel[1])
      } catch {
        /* sin selección */
      }
  }

  // ---------- inicio de sesión (Supabase: Microsoft o enlace mágico) ----------
  const cfg = () => window.MDA_CONFIG || {}
  const dominio = () => String(cfg().dominioCorreo || '').trim().toLowerCase()
  const delDominio = (email) => !dominio() || String(email || '').toLowerCase().endsWith('@' + dominio())
  const MS_LOGO = `<svg width="18" height="18" viewBox="0 0 21 21" aria-hidden="true"><rect x="1" y="1" width="9" height="9" fill="#F25022"/><rect x="11" y="1" width="9" height="9" fill="#7FBA00"/><rect x="1" y="11" width="9" height="9" fill="#00A4EF"/><rect x="11" y="11" width="9" height="9" fill="#FFB900"/></svg>`
  let loginError = ''

  /** Error que devuelve Microsoft o Supabase en la URL al volver del ingreso (y se limpia de la barra). */
  function errorDeUrl() {
    const q = new URLSearchParams(location.search)
    const h = new URLSearchParams(location.hash.replace(/^#/, ''))
    const d = q.get('error_description') || h.get('error_description') || q.get('error') || h.get('error')
    if (!d) return ''
    history.replaceState(null, '', location.pathname)
    const t = d.replace(/\+/g, ' ')
    if (/database error|solo se permiten/i.test(t)) return `Solo pueden ingresar cuentas @${dominio() || 'de la empresa'}.`
    return 'No se pudo iniciar sesión: ' + t
  }

  function renderLogin(msg = '', err = loginError, busy = false) {
    const micro = (cfg().ingreso || 'microsoft') === 'microsoft'
    const dom = dominio()
    $('#app').innerHTML = `<div class="login">
      <div class="login-top">${themeSwitch()}</div>
      <form class="card login-card" id="login-form">
        <div class="login-brand"><img src="assets/logo-mda-blanco.png" alt="MDA Inmobiliaria" width="150" height="56"></div>
        <h1>Portal de Reportes</h1>
        ${
          micro
            ? `<p class="mute">Administración &amp; Finanzas · ingresa con tu cuenta Microsoft${dom ? ` @${esc(dom)}` : ''}.</p>
              ${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}
              <button class="btn pri btn-ms" type="submit"${busy ? ' disabled' : ''}>${MS_LOGO}${busy ? 'Abriendo Microsoft…' : 'Ingresar con Microsoft'}</button>`
            : msg
              ? `<p role="status">${esc(msg)}</p>`
              : `<p class="mute">Administración &amp; Finanzas · ingresa con tu correo corporativo.</p>
                <label class="field">Correo<input type="email" id="login-email" required autocomplete="email" placeholder="${esc(dom ? 'nombre@' + dom : 'nombre@empresa.cl')}"></label>
                ${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}
                <button class="btn pri" type="submit"${busy ? ' disabled' : ''}>${busy ? 'Enviando…' : 'Enviar enlace de acceso'}</button>`
        }
      </form>
    </div>`
    $('#login-form').addEventListener('submit', async (e) => {
      e.preventDefault()
      loginError = ''
      const volver = location.origin + location.pathname
      if (micro) {
        renderLogin('', '', true)
        const { error } = await S.sb.auth.signInWithOAuth({
          provider: 'azure',
          options: { scopes: 'openid profile email', redirectTo: volver, queryParams: { prompt: 'select_account' } },
        })
        if (error) renderLogin('', 'No se pudo abrir el ingreso de Microsoft: ' + error.message)
        return
      }
      const em = $('#login-email').value.trim().toLowerCase()
      if (!delDominio(em)) return renderLogin('', `Usa tu correo corporativo @${dom}.`)
      renderLogin('', '', true)
      const { error } = await S.sb.auth.signInWithOtp({ email: em, options: { emailRedirectTo: volver } })
      if (error) renderLogin('', 'No se pudo enviar el enlace: ' + error.message)
      else renderLogin(`Te enviamos un enlace de acceso a ${em}. Ábrelo desde este equipo.`)
    })
  }

  // ---------- bases ----------
  async function loadModule(id, meta) {
    try {
      const rows = await S.storage.loadRows(id)
      S.slots[id] = { status: 'ready', data: { rows, meta } }
    } catch {
      S.slots[id] = { status: 'error' }
      U.toast('No se pudo leer la base guardada de ' + labelOf(id) + '.')
    }
    if (S.route.id === id) renderApp()
  }

  async function loadAll() {
    try {
      const all = await S.storage.loadAllMeta()
      for (const m of MDA.MODULES) {
        if (all[m.id]) loadModule(m.id, all[m.id])
        else S.slots[m.id] = { status: 'empty' }
      }
      if (S.unsub) S.unsub()
      S.unsub = S.storage.subscribe((id, meta) => {
        if (!MDA.MODS[id]) return
        const s = S.slots[id]
        if (!s || !s.data || s.data.meta.version !== meta.version) loadModule(id, meta)
      })
    } catch {
      for (const m of MDA.MODULES) S.slots[m.id] = { status: 'error' }
      U.toast('No se pudo conectar con el almacenamiento compartido.')
    }
    renderApp()
  }

  // ---------- archivos ----------
  async function handleFiles(list) {
    const mod = curMod()
    // con la ventana de carga abierta, los avisos van dentro de ella (el aviso flotante quedaría detrás)
    const fail = (t) => {
      const e = pickerOpen() && $('#pick-err')
      if (!e) return U.toast(t)
      e.textContent = t
      e.hidden = false
    }
    if ($('#pick-err')) $('#pick-err').hidden = true
    if (!mod) return fail('Abre primero el informe al que corresponde el archivo.')
    if (!S.user || S.user.rol !== 'editor') return fail('Solo los usuarios con rol editor pueden cargar bases.')
    const files = list.filter(MDA.upload.isExcel)
    if (!files.length) return fail('Usa archivos Excel (.xlsx, .xlsm o .xls).')
    if (mod.upload === 'single' && files.length > 1) U.toast('Este informe usa un solo archivo: se tomará ' + files[0].name)
    const z = pickerOpen() && $('#dlg-host [data-pick-zone]')
    if (z) z.classList.add('busy')
    try {
      S.pending = await MDA.upload.readFiles(mod, files)
      openDialog()
    } catch (e) {
      if (z) z.classList.remove('busy')
      fail(e && e.message ? e.message : 'No se pudo leer el archivo.')
    }
  }

  async function save(corte, accounts) {
    const p = S.pending
    const m = MDA.MODS[p.modId]
    const prev = (S.slots[m.id] && S.slots[m.id].data) || null
    const ds = MDA.upload.buildDataset(m, p, { corte, usuario: S.user.nombre, prev, accounts })
    await S.storage.save(m.id, ds.rows, ds.meta)
    S.slots[m.id] = { status: 'ready', data: ds }
    S.pending = null
    closeDialog()
    renderApp()
    U.toast(S.storage.kind === 'supabase' ? 'Base guardada. Todo el equipo verá esta versión.' : 'Base guardada en este navegador (modo local, sin Supabase configurado).')
  }

  // ---------- diálogo de carga: resumen, cuentas (si aplica) y fecha de corte obligatoria ----------
  function openDialog() {
    const p = S.pending
    const mod = MDA.MODS[p.modId]
    const info =
      mod.upload === 'accounts'
        ? 'Confirma la cuenta de cada archivo. Las cuentas que no subas ahora se mantienen como están.'
        : mod.upload === 'history'
          ? 'Los meses ' + (p.items.length > 1 ? 'de los archivos' : 'del archivo') + ' se agregan al histórico; si un mes ya existe, prevalece el archivo cuyo último mes es más reciente.'
          : ''
    $('#dlg-host').innerHTML = `<dialog class="dlg" aria-labelledby="dlg-t"><form id="dlg-form">
      <h3 id="dlg-t">Cargar base de ${esc(mod.label)}</h3>
      ${info ? `<p>${info}</p>` : ''}
      <div class="files">${p.items
        .map(
          (it, i) => `<div class="fileRow"><div><b>${esc(it.name)}</b><span>${esc(it.parsed.resumen)}</span></div>${
            mod.upload === 'accounts' && mod.accounts
              ? `<select data-acc="${i}" aria-label="${esc('Cuenta de ' + it.name)}"><option value="">Elegir cuenta…</option>${Object.entries(mod.accounts)
                  .map(([k, v]) => `<option value="${esc(k)}"${it.parsed.account === k ? ' selected' : ''}>${esc(k)} · ${esc(v)}</option>`)
                  .join('')}</select>`
              : ''
          }</div>`,
        )
        .join('')}</div>
      <label class="field">Fecha de corte de la información<input type="date" id="dlg-corte" required value="${esc(p.corte)}"></label>
      <p>Se usa para calcular vencimientos y aparece como “Última actualización”.</p>
      <p class="err" role="alert" id="dlg-err" hidden></p>
      <div class="row"><button type="button" class="btn" data-dlg-cancel>Cancelar</button><button type="submit" class="btn pri">Guardar base</button></div>
    </form></dialog>`
    const d = $('#dlg-host dialog')
    let busy = false
    const err = (t) => {
      const e = $('#dlg-err')
      e.textContent = t
      e.hidden = !t
    }
    const cancel = () => {
      if (busy) return
      S.pending = null
      closeDialog()
    }
    d.addEventListener('cancel', (e) => {
      e.preventDefault()
      cancel()
    })
    d.querySelector('[data-dlg-cancel]').addEventListener('click', cancel)
    $('#dlg-form').addEventListener('submit', async (e) => {
      e.preventDefault()
      const corte = $('#dlg-corte').value
      if (!corte) return err('Indica la fecha de corte.')
      let accs
      if (mod.upload === 'accounts') {
        accs = [...d.querySelectorAll('[data-acc]')].map((s) => s.value)
        if (accs.some((a) => !a)) return err('Elige la cuenta de cada archivo.')
        if (new Set(accs).size !== accs.length) return err('Hay dos archivos para la misma cuenta.')
      }
      err('')
      busy = true
      const btns = d.querySelectorAll('button')
      btns.forEach((b) => (b.disabled = true))
      const sub = d.querySelector('button[type=submit]')
      sub.textContent = 'Guardando…'
      try {
        await save(corte, accs)
      } catch (x) {
        busy = false
        btns.forEach((b) => (b.disabled = false))
        sub.textContent = 'Guardar base'
        err('No se pudo guardar: ' + (x && x.message ? x.message : String(x)))
      }
    })
    d.showModal()
  }
  // ---------- ventana para elegir o arrastrar archivos ----------
  function openPicker() {
    const mod = curMod()
    if (!mod) return
    const multi = mod.upload !== 'single'
    const que =
      mod.upload === 'history'
        ? 'uno o varios informes mensuales'
        : mod.upload === 'accounts'
          ? 'uno o varios Excel, cada uno de su cuenta'
          : 'el Excel del informe'
    closeDialog()
    $('#dlg-host').innerHTML = `<dialog class="dlg pick" aria-labelledby="pick-t"><div class="pick-in">
      <div class="pick-h"><h3 id="pick-t">Cargar base de ${esc(mod.label)}</h3><button type="button" class="pick-x" data-pick-close aria-label="Cerrar">×</button></div>
      <button type="button" class="pick-zone" data-pick-zone>
        ${U.icons.upload(34)}
        <b>Arrastra ${multi ? 'los archivos' : 'el archivo'} aquí, o haz clic para seleccionar</b>
        <span>Excel (.xlsx, .xlsm, .xls) · ${esc(que)}</span>
      </button>
      <p class="err" role="alert" id="pick-err" hidden></p>
      <p class="pick-n">Después de leerlos te pediremos la fecha de corte antes de guardar.</p>
      <div class="row"><button type="button" class="btn" data-pick-close>Cancelar</button></div>
    </div></dialog>`
    const d = $('#dlg-host dialog')
    const z = d.querySelector('[data-pick-zone]')
    let n = 0
    const on = (v) => z.classList.toggle('over', v)
    d.querySelectorAll('[data-pick-close]').forEach((b) => b.addEventListener('click', closeDialog))
    d.addEventListener('cancel', (e) => {
      e.preventDefault()
      closeDialog()
    })
    z.addEventListener('click', () => $('#file').click())
    z.addEventListener('dragenter', (e) => {
      e.preventDefault()
      n++
      on(true)
    })
    z.addEventListener('dragover', (e) => {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    })
    z.addEventListener('dragleave', () => {
      n = Math.max(0, n - 1)
      if (!n) on(false)
    })
    z.addEventListener('drop', (e) => {
      e.preventDefault()
      e.stopPropagation()
      n = 0
      on(false)
      const fl = [...((e.dataTransfer && e.dataTransfer.files) || [])]
      if (fl.length) handleFiles(fl)
    })
    d.showModal()
  }
  const pickerOpen = () => !!$('#dlg-host dialog.pick')

  function closeDialog() {
    const d = $('#dlg-host dialog')
    if (d && d.open) d.close()
    $('#dlg-host').innerHTML = ''
  }

  // ---------- eventos ----------
  function goBase(f) {
    const mod = curMod()
    if (!mod) return
    BaseView.setFilters(mod, f)
    location.hash = '#' + mod.id + '-base'
  }

  /** Asigna un valor al estado del informe y redibuja. */
  function setReport(key, value) {
    const mod = curMod()
    const slot = mod && S.slots[mod.id]
    if (!slot || !slot.data) return
    const st = reportState(mod)
    st[key] = value
    if (mod.report.onChange) mod.report.onChange(st, key, slot.data)
    renderContent()
  }

  function onValue(e) {
    const t = e.target
    const mod = curMod()
    const slot = mod && S.slots[mod.id]
    if (!slot || !slot.data) return
    if (t.dataset.bf != null) {
      const r = BaseView.handle(mod, slot.data, e)
      if (r === 'results') renderBaseResults()
      else if (r) renderContent()
      return
    }
    if (t.dataset.k == null || t.tagName === 'BUTTON') return
    const isText = t.tagName === 'INPUT' && t.type !== 'checkbox'
    if (isText ? e.type !== 'input' : e.type !== 'change') return
    setReport(t.dataset.k, t.type === 'checkbox' ? t.checked : t.value)
  }

  function activate(el, e) {
    const mod = curMod()
    const slot = mod && S.slots[mod.id]
    if (el.dataset.go != null) return goBase(JSON.parse(el.dataset.go))
    if (el.dataset.act != null && mod && slot && slot.data) {
      const fn = mod.report.actions && mod.report.actions[el.dataset.act]
      if (fn) {
        fn(reportState(mod), el.dataset.arg, slot.data)
        renderContent()
      }
      return
    }
    if (el.dataset.k != null && el.dataset.v != null) return setReport(el.dataset.k, el.dataset.v)
    if (mod && slot && slot.data) {
      const r = BaseView.handle(mod, slot.data, e)
      if (r === 'top') {
        renderContent()
        const c = $('#contenido')
        if (c) c.scrollIntoView({ block: 'start' })
      } else if (r) renderContent()
    }
  }

  function onClick(e) {
    const t = e.target
    const th = t.closest('button[data-set-theme]')
    if (th) return setTheme(th.dataset.setTheme)
    if (t.closest('[data-pick]')) return openPicker()
    if (t.closest('[data-logout]')) return S.sb.auth.signOut()
    const tab = t.closest('[data-tab]')
    if (tab) {
      history.replaceState(null, '', '#' + S.route.id + (tab.dataset.tab === 'base' ? '-base' : ''))
      S.route = { ...S.route, tab: tab.dataset.tab }
      return renderApp()
    }
    if (t.closest('[data-skip]')) {
      e.preventDefault()
      const c = $('#contenido')
      if (c) c.focus()
      return
    }
    const el = t.closest('[data-go],[data-act],button[data-k],[data-sort],[data-page],[data-base]')
    if (el && !el.disabled) activate(el, e)
  }

  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return
    const tr = e.target.closest && e.target.closest('tr[data-go], tr[data-act]')
    if (!tr || tr !== e.target) return
    e.preventDefault()
    activate(tr, e)
  }

  // arrastrar y soltar en cualquier parte de la página del informe
  let dragN = 0
  const isFiles = (e) => !!e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files')
  function showDrop(on) {
    const mod = curMod()
    const d = $('#drop')
    if (!on || !mod) return (d.hidden = true)
    d.querySelector('b').textContent =
      mod.upload === 'history'
        ? 'Suelta aquí uno o varios informes de ' + mod.label
        : mod.upload === 'accounts'
          ? 'Suelta aquí los Excel de ' + mod.label + ' (uno o varios, cada uno de su cuenta)'
          : 'Suelta aquí el Excel de ' + mod.label
    d.hidden = false
  }
  function bindDrag() {
    document.addEventListener('dragenter', (e) => {
      if (!curMod() || !isFiles(e) || !S.user) return
      e.preventDefault()
      if (pickerOpen()) return
      dragN++
      showDrop(true)
    })
    document.addEventListener('dragover', (e) => {
      if (curMod() && isFiles(e)) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }
    })
    document.addEventListener('dragleave', (e) => {
      if (!isFiles(e)) return
      dragN = Math.max(0, dragN - 1)
      if (!dragN) showDrop(false)
    })
    document.addEventListener('drop', (e) => {
      dragN = 0
      showDrop(false)
      if (!isFiles(e)) return
      e.preventDefault()
      if (S.user && !pickerOpen()) handleFiles([...e.dataTransfer.files])
    })
  }

  // ---------- arranque ----------
  async function start() {
    applyTheme(readTheme('mda-theme:last') || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
    S.route = parseHash()
    for (const m of MDA.MODULES) S.slots[m.id] = { status: 'loading' }
    const app = $('#app')
    app.addEventListener('click', onClick)
    app.addEventListener('input', onValue)
    app.addEventListener('change', onValue)
    app.addEventListener('keydown', onKey)
    $('#file').addEventListener('change', (e) => {
      const fl = [...(e.target.files || [])]
      e.target.value = ''
      handleFiles(fl)
    })
    bindDrag()
    window.addEventListener('hashchange', () => {
      S.route = parseHash()
      renderApp()
      window.scrollTo(0, 0)
    })

    try {
      S.sb = await MDA.storage.loadSupabase(window.MDA_CONFIG)
    } catch (e) {
      S.sb = null
      U.toast(e.message)
    }
    if (!S.sb) {
      S.storage = MDA.storage.localAdapter()
      S.user = LOCAL_USER
      renderApp()
      return loadAll()
    }
    S.storage = MDA.storage.supabaseAdapter(S.sb)
    loginError = errorDeUrl()
    renderApp()
    let loadedFor = null
    const refresh = async () => {
      let u = null
      try {
        u = await MDA.storage.currentUser(S.sb)
      } catch {
        u = null
      }
      if (u && !delDominio(u.email)) {
        // cuenta de otro dominio: se cierra la sesión (la base de datos tampoco le entrega datos)
        loginError = `La cuenta ${u.email} no tiene acceso. Ingresa con tu cuenta @${dominio()}.`
        await S.sb.auth.signOut()
        u = null
      }
      S.user = u
      if (u) {
        const saved = readTheme('mda-theme:' + u.id)
        if (saved) applyTheme(saved)
      }
      renderApp()
      if (u && loadedFor !== u.id) {
        loadedFor = u.id
        loadAll()
      }
      if (!u) loadedFor = null
    }
    await refresh()
    S.sb.auth.onAuthStateChange(() => refresh())
  }

  MDA.app = { MENU, labelOf, sectionOf, parseHash, state: S, handleFiles }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})((window.MDA = window.MDA || {}))
