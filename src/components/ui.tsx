import type { CSSProperties, ReactNode } from 'react'

export function Card({ title, sub, children, className = '', style }: { title?: ReactNode; sub?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <section className={'card ' + className} style={style}>
      {title && (
        <h2>
          <span>{title}</span>
          {sub && <small>{sub}</small>}
        </h2>
      )}
      {children}
    </section>
  )
}

export function Kpi({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'warn' | 'neg' | 'small' }) {
  return (
    <div className="kpi">
      <span>{label}</span>
      <b className={tone === 'warn' ? 'warn' : tone === 'neg' ? 'ng' : tone === 'small' ? 'kpi-small' : ''}>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  )
}

export function Kpis({ children, compact }: { children: ReactNode; compact?: boolean }) {
  return <div className={'kpis' + (compact ? ' k6' : '')}>{children}</div>
}

/** Botones segmentados (selector de opciones). */
export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void; label: string }) {
  return (
    <span className="seg" role="group" aria-label={label}>
      {options.map(([k, l]) => (
        <button key={k} type="button" className={value === k ? 'on' : ''} aria-pressed={value === k} onClick={() => onChange(k)}>
          {l}
        </button>
      ))}
    </span>
  )
}

export function Field({ label, children, flex }: { label: ReactNode; children: ReactNode; flex?: string }) {
  return (
    <label className="field" style={flex ? { flex } : undefined}>
      {label}
      {children}
    </label>
  )
}

export function Select({ value, onChange, options, all = 'Todos', ...rest }: { value: string; onChange: (v: string) => void; options: Array<[string, string]>; all?: string | null } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'>) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {all !== null && <option value="">{all}</option>}
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  )
}

export function Bar({ children }: { children: ReactNode }) {
  return <div className="bar">{children}</div>
}

export function Legend({ items }: { items: Array<{ color?: string; label: ReactNode; value?: ReactNode; sub?: ReactNode; dashed?: boolean; outline?: boolean }> }) {
  return (
    <div className="legend">
      {items.map((it, i) => (
        <div key={i}>
          <span>
            {it.color && <i style={it.dashed ? { background: 'none', border: '2px dashed ' + it.color } : it.outline ? { background: 'none', border: '2px solid ' + it.color } : { background: it.color }} />}
            {it.label}
          </span>
          {it.value != null && <b>{it.value}</b>}
          {it.sub != null && <span>{it.sub}</span>}
        </div>
      ))}
    </div>
  )
}

/** Barra apilada horizontal (segmentos con ancho en %). */
export function StackBar({ segments, big, label, darkText }: { segments: Array<{ v: number; color: string; title?: string; text?: string; dark?: boolean }>; big?: boolean; label: string; darkText?: boolean }) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.v), 0) || 1
  return (
    <div className={'stack' + (big ? ' big' : '')} role="img" aria-label={label}>
      {segments.map((s, i) =>
        s.v > 0 ? (
          <div key={i} className="sg" style={{ width: (s.v / total) * 100 + '%', background: s.color }} title={s.title}>
            {s.text && s.v / total > 0.07 && <span style={{ color: s.dark || darkText ? '#13203A' : '#fff' }}>{s.text}</span>}
          </div>
        ) : null,
      )}
    </div>
  )
}

/** Barra horizontal simple proporcional. */
export function HBar({ value, max, text }: { value: number; max: number; text?: string }) {
  return (
    <div className="hb">
      <div style={{ width: (Math.max(0, value) / (max || 1)) * 100 + '%' }} />
      {text && <span>{text}</span>}
    </div>
  )
}

export function EmptyRow({ cols, text = 'Sin registros para estos filtros' }: { cols: number; text?: string }) {
  return (
    <tr>
      <td colSpan={cols} className="empty-row">
        {text}
      </td>
    </tr>
  )
}

/** Fila de tabla clicable y accesible con teclado. */
export function ClickRow({ onOpen, children, className = '', title }: { onOpen: () => void; children: ReactNode; className?: string; title?: string }) {
  return (
    <tr
      className={'click ' + className}
      tabIndex={0}
      title={title}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen()
        }
      }}
    >
      {children}
    </tr>
  )
}
