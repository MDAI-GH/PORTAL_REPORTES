import { useMemo, useState } from 'react'
import { fecha, uniq } from '../lib/format'
import { usePersisted } from '../lib/store'
import type { ColumnDef, Dataset, Filters, ModuleDef } from '../modules/types'
import { Card, EmptyRow } from './ui'
import { toast } from './Toast'

const PAGE = 100

export interface BaseState {
  f: Filters
  sort: { key: string; dir: 1 | -1 }
  page: number
}

export const baseKey = (id: string) => 'base:' + id

function cellValue<R>(c: ColumnDef<R>, r: R): unknown {
  return c.value ? c.value(r) : (r as Record<string, unknown>)[c.key]
}

function copyText(v: unknown, key: string): string {
  if (v == null) return ''
  if (typeof v === 'number') return String(Math.round(v * 10000) / 10000).replace('.', ',')
  const s = String(v)
  if (/^(f|fecha)/i.test(key) && /^\d{4}-\d{2}-\d{2}$/.test(s)) return fecha(s)
  return s.replace(/[\t\r\n]+/g, ' ')
}

export function BaseView<R>({ mod, data }: { mod: ModuleDef<R>; data: Dataset<R> }) {
  const B = mod.base
  const [st, setSt] = usePersisted<BaseState>(baseKey(mod.id), { f: {}, sort: B.defaultSort, page: 0 })
  const [ver, setVer] = useState(0) // para reiniciar el formulario al limpiar
  const prepared = useMemo(() => (B.prep ? B.prep(data.rows, data.meta) : data.rows), [B, data])
  const filtered = useMemo(() => prepared.filter((r) => B.match(r, st.f)), [prepared, st.f, B])
  const rows = useMemo(() => {
    const c = B.columns.find((x) => x.key === st.sort.key)
    if (!c) return filtered
    const val = (r: R) => {
      const v = cellValue(c, r)
      if (c.num) return v == null || v === '' ? -Infinity : Number(v) || 0
      return v == null ? '' : String(v)
    }
    const d = st.sort.dir
    return [...filtered].sort((a, b) => {
      const x = val(a)
      const y = val(b)
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * d
      return String(x).localeCompare(String(y), 'es', { numeric: true }) * d
    })
  }, [filtered, st.sort, B])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const page = Math.min(st.page, pages - 1)
  const view = rows.slice(page * PAGE, page * PAGE + PAGE)

  const setF = (name: string, v: string) => setSt((p) => ({ ...p, f: { ...p.f, [name]: v }, page: 0 }))
  const copy = async () => {
    const head = B.columns.map((c) => c.label).join('\t')
    const body = rows.map((r) => B.columns.map((c) => copyText(cellValue(c, r), c.key)).join('\t')).join('\n')
    try {
      await navigator.clipboard.writeText(head + '\n' + body)
      toast(rows.length.toLocaleString('es-CL') + ' filas copiadas. Pégalas en Excel.')
    } catch {
      toast('No se pudo copiar desde este navegador.')
    }
  }

  return (
    <div className="wrap">
      <Card
        title="Filtros"
        sub={
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              setSt((p) => ({ ...p, f: {}, page: 0 }))
              setVer((v) => v + 1)
            }}
          >
            Limpiar filtros
          </button>
        }
      >
        <form className="bar" key={ver} onSubmit={(e) => e.preventDefault()}>
          {B.filters.map((x) => {
            const v = st.f[x.name] || ''
            const id = `f-${mod.id}-${x.name}`
            if (x.type === 'select')
              return (
                <label className="field" style={{ flex: x.flex }} key={x.name} htmlFor={id}>
                  {x.label}
                  <select id={id} value={v} onChange={(e) => setF(x.name, e.target.value)}>
                    <option value="">Todos</option>
                    {x.options(prepared).map(([val, lab]) => (
                      <option key={val} value={val}>
                        {lab}
                      </option>
                    ))}
                  </select>
                </label>
              )
            if (x.type === 'choice')
              return (
                <label className="field" style={{ flex: x.flex }} key={x.name} htmlFor={id}>
                  {x.label}
                  <select id={id} value={v || x.choices[0][0]} onChange={(e) => setF(x.name, e.target.value)}>
                    {x.choices.map(([val, lab]) => (
                      <option key={val} value={val}>
                        {lab}
                      </option>
                    ))}
                  </select>
                </label>
              )
            if (x.type === 'date' || x.type === 'month')
              return (
                <label className="field" style={{ flex: x.flex }} key={x.name} htmlFor={id}>
                  {x.label}
                  <input id={id} type={x.type} value={v} onChange={(e) => setF(x.name, e.target.value)} />
                </label>
              )
            if (x.type !== 'text') return null
            return (
              <label className="field" style={{ flex: x.flex }} key={x.name} htmlFor={id}>
                {x.label}
                <input id={id} type="search" value={v} placeholder={x.placeholder} list={x.suggest ? id + '-dl' : undefined} onChange={(e) => setF(x.name, e.target.value)} />
                {x.suggest && (
                  <datalist id={id + '-dl'}>
                    {uniq(prepared.map(x.suggest)).map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                )}
              </label>
            )
          })}
        </form>
      </Card>
      <Card
        title={<span aria-live="polite">{B.count(rows)}</span>}
        sub={
          <button className="btn sm" type="button" onClick={copy}>
            Copiar a Excel
          </button>
        }
      >
        <div className="tbox">
          <table className="base" style={{ minWidth: B.minWidth }}>
            <thead>
              <tr>
                {B.columns.map((c) => {
                  const on = st.sort.key === c.key
                  return (
                    <th key={c.key} className={c.num ? 'n' : ''} aria-sort={on ? (st.sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                      <button
                        type="button"
                        className="th-sort"
                        onClick={() => setSt((p) => ({ ...p, sort: { key: c.key, dir: p.sort.key === c.key ? ((-p.sort.dir) as 1 | -1) : 1 } }))}
                      >
                        {c.label}
                        {on ? (st.sort.dir > 0 ? ' ▲' : ' ▼') : ''}
                      </button>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {view.length ? (
                view.map((r, i) => (
                  <tr key={i}>
                    {B.columns.map((c) => (
                      <td key={c.key} className={(c.num ? 'n' : '') + (c.wrap ? ' w' : '')}>
                        {c.cell ? c.cell(r) : String(cellValue(c, r) ?? '')}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <EmptyRow cols={B.columns.length} />
              )}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <nav className="pager" aria-label="Paginación">
            <button className="btn" type="button" disabled={!page} onClick={() => setSt((p) => ({ ...p, page: page - 1 }))}>
              Anterior
            </button>
            <span>
              Página {page + 1} de {pages}
            </span>
            <button className="btn" type="button" disabled={page >= pages - 1} onClick={() => setSt((p) => ({ ...p, page: page + 1 }))}>
              Siguiente
            </button>
          </nav>
        )}
      </Card>
    </div>
  )
}
