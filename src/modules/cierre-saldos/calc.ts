import { accountKey, type CsRow, type Indicadores } from './parser'

export type Moneda = 'clp' | 'uf' | 'usd'

export const conv = (v: number, mes: string, cur: Moneda, ind: Indicadores): number | null => {
  if (cur === 'clp') return v
  const d = ind[mes]?.[cur]
  return d ? v / d : null
}

export const sumMes = (rows: CsRow[], mes: string, f: (r: CsRow) => boolean = () => true) =>
  rows.reduce((s, r) => (r.mes === mes && f(r) ? s + r.saldo : s), 0)

export function mesAnterior(meses: string[], mes: string): string {
  const i = meses.indexOf(mes)
  return i > 0 ? meses[i - 1] : ''
}
export const mismoMesAnoAnterior = (mes: string) => +mes.slice(0, 4) - 1 + mes.slice(4)

export interface EmpVar {
  k: string
  rut: string
  emp: string
  g: string
  n: number
  a: number
  b: number
}

/** Saldo por empresa en el mes elegido (a) y el de comparación (b). */
export function porEmpresa(rows: CsRow[], mes: string, cmp: string): EmpVar[] {
  const E = new Map<string, EmpVar>()
  for (const r of rows) {
    if (r.mes !== mes && r.mes !== cmp) continue
    const k = r.rut + '|' + r.emp
    let e = E.get(k)
    if (!e) E.set(k, (e = { k, rut: r.rut, emp: r.emp, g: r.g, n: 0, a: 0, b: 0 }))
    if (r.mes === mes) {
      e.a += r.saldo
      e.n++
    } else e.b += r.saldo
  }
  return [...E.values()]
}

/** Cuentas con el mismo saldo en los últimos 3 meses hasta `mes`, y cuántos meses seguidos llevan así. */
export function sinMovimiento(rows: CsRow[], meses: string[], mes: string): Array<{ r: CsRow; n: number }> {
  const i = meses.indexOf(mes)
  if (i < 2) return []
  const idx = new Map<string, CsRow>()
  for (const r of rows) idx.set(accountKey(r) + '|' + r.mes, r)
  const out: Array<{ r: CsRow; n: number }> = []
  for (const r of rows) {
    if (r.mes !== mes) continue
    let n = 0
    for (let j = i; j >= 0; j--) {
      const x = idx.get(accountKey(r) + '|' + meses[j])
      if (x && x.saldo === r.saldo) n++
      else break
    }
    if (n >= 3) out.push({ r, n })
  }
  return out.sort((a, b) => b.n - a.n || Math.abs(b.r.saldo) - Math.abs(a.r.saldo))
}
