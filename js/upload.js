/* Lectura de archivos y armado de la base a guardar. */
;(function (MDA) {
  const isExcel = (f) => /\.(xlsx|xlsm|xls)$/i.test(f.name)

  /** Lee y valida los archivos; devuelve lo necesario para el diálogo de carga. */
  async function readFiles(mod, files) {
    const list = mod.upload === 'single' ? files.slice(0, 1) : files
    const items = []
    for (const f of list) {
      const wb = MDA.X.readWorkbook(f.data || (await f.arrayBuffer()))
      try {
        items.push({ name: f.name, parsed: mod.parse(wb, f.name) })
      } catch (e) {
        throw new Error((list.length > 1 ? f.name + ': ' : '') + (e && e.message ? e.message : String(e)))
      }
    }
    let corte = MDA.guessCorte(list[0].name)
    if (mod.upload === 'history') {
      // histórico: último mes del archivo más reciente
      const sug = items.map((i) => i.parsed.corteSugerido).filter(Boolean).sort().pop()
      const named = list.length === 1 && MDA.corteDesdeNombre(list[0].name) !== null
      if (sug && !named) corte = sug.length === 7 ? MDA.F.lastDayOfMonth(sug) : sug
    }
    // informes que traen su propia fecha (p. ej. Informe de Ventas: celda =HOY()-1 de la hoja)
    if (mod.corteDelArchivo && items[0].parsed.corteSugerido) corte = items[0].parsed.corteSugerido
    return { modId: mod.id, items, corte }
  }

  /** Construye filas y metadata a guardar. ctx = { corte, usuario, prev, accounts } */
  function buildDataset(mod, p, ctx) {
    const cargado = new Date().toISOString()
    const files = p.items.map((i) => i.name)
    const prev = ctx.prev || null
    let rows
    if (mod.upload === 'accounts') {
      const accs = ctx.accounts || []
      const set = new Set(accs)
      const keep = ((prev && prev.rows) || []).filter((r) => !set.has(mod.accountOf(r)))
      rows = keep.concat(p.items.flatMap((it, i) => it.parsed.rows.map((r) => mod.withAccount(r, accs[i]))))
    } else if (mod.upload === 'history') {
      rows = mod.merge((prev && prev.rows) || [], p.items.flatMap((i) => i.parsed.rows))
    } else {
      rows = p.items[0].parsed.rows
    }
    const extra = mod.extraMeta
      ? mod.extraMeta(
          rows,
          p.items.map((i) => i.parsed),
          { prev: (prev && prev.meta) || null, corte: ctx.corte, cargado, accounts: ctx.accounts, files },
        )
      : null
    const meta = { corte: ctx.corte, archivo: files.join(', '), cargado, usuario: ctx.usuario, n: rows.length, version: Date.now() }
    if (extra) meta.extra = extra
    return { rows, meta }
  }

  MDA.upload = { isExcel, readFiles, buildDataset }
})((window.MDA = window.MDA || {}))
