import { MENU, MODS } from '../modules/registry'

export function Sidebar({ active }: { active: string }) {
  return (
    <nav className="side" aria-label="Informes">
      <div className="brand">
        <img src="./logo-mda-blanco.png" alt="MDA Inmobiliaria" width={160} height={59} />
        <b>Portal de Reportes</b>
        <span>Administración &amp; Finanzas</span>
      </div>
      <div className="menu">
        {MENU.map((s) => (
          <div key={s.sec} role="group" aria-labelledby={'sec-' + s.sec}>
            <div className="sec" id={'sec-' + s.sec}>
              {s.sec}
            </div>
            {s.items.map(([id, label]) => (
              <a key={id} href={'#' + id} className={active === id ? 'on' : ''} aria-current={active === id ? 'page' : undefined}>
                {label}
                {id !== 'dashboard' && !MODS[id] && <i>Pronto</i>}
              </a>
            ))}
          </div>
        ))}
      </div>
    </nav>
  )
}
