/*
 * Gráficos livianos en SVG/HTML (sin dependencias), con el mismo estilo en todos los informes:
 * marcas delgadas, extremo redondeado de 4px, 2px de separación entre barras, rejilla tenue,
 * etiquetas selectivas y un <title> en cada marca (tooltip al pasar el mouse). Los valores
 * exactos siempre están además en una tabla del informe.
 *
 *   MDA.Charts.columns({ labels, series: [{ name, color, values }], stacked, fmt, axisFmt, height })
 *   MDA.Charts.lines({ labels, series: [{ name, color, values }], min, max, fmt, axisFmt, height, width })
 *   MDA.Charts.diverging(items: [{ name, v, title, go }], { fmt })
 *   MDA.Charts.legend([{ name, color, line }])
 */
;(function (MDA) {
  const esc = (v) => MDA.U.esc(v)
  const r1 = (v) => Math.round(v * 10) / 10

  /** Marcas "redondas" para el eje: 0 / 50.000 / 100.000 … */
  function niceTicks(min, max, n = 4) {
    if (min === max) max = min + 1
    const span = max - min
    const step0 = span / n
    const mag = 10 ** Math.floor(Math.log10(step0))
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || 10 * mag
    const lo = Math.floor(min / step) * step
    const hi = Math.ceil(max / step) * step
    const out = []
    for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6)
    return out
  }

  /** Columnas agrupadas o apiladas por período, con valores negativos bajo la línea de cero. */
  function columns({ labels, series, stacked = false, fmt = String, axisFmt = fmt, height = 240, width = 720, label = '', showLast = true }) {
    const W = width
    const H = height
    const L = 64
    const R = 12
    const T = 22
    const B = 30
    const n = labels.length
    if (!n) return ''
    const sums = labels.map((_, i) => {
      if (!stacked) return series.map((s) => s.values[i] || 0)
      let p = 0
      let m = 0
      series.forEach((s) => ((s.values[i] || 0) >= 0 ? (p += s.values[i] || 0) : (m += s.values[i] || 0)))
      return [p, m]
    })
    const all = sums.flat()
    const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all))
    const y0 = ticks[0]
    const y1 = ticks[ticks.length - 1]
    const y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0 || 1))
    const band = (W - L - R) / n
    const k = stacked ? 1 : series.length
    const bw = Math.min(24, Math.max(4, (band * 0.7 - (k - 1) * 2) / k))
    const grid = ticks
      .map((t) => `<line x1="${L}" x2="${W - R}" y1="${r1(y(t))}" y2="${r1(y(t))}" class="${t === 0 ? 'ch-zero' : 'ch-grid'}" stroke="#c7d0dd"/><text x="${L - 8}" y="${r1(y(t)) + 4}" class="ch-ax" fill="#6b7a90" font-size="11" text-anchor="end">${esc(axisFmt(t))}</text>`)
      .join('')
    const step = Math.ceil(n / Math.floor((W - L - R) / 46))
    const xl = labels.map((l, i) => ((i % step === 0 && n - 1 - i >= step) || i === n - 1 ? `<text x="${r1(L + band * i + band / 2)}" y="${H - 10}" class="ch-ax" fill="#6b7a90" font-size="11" text-anchor="middle">${esc(l)}</text>` : '')).join('')
    /** rectángulo con extremo de dato redondeado (4px) y base recta */
    const bar = (x, v0, v1, color, t) => {
      const ya = y(v0)
      const yb = y(v1)
      const top = Math.min(ya, yb)
      const h = Math.max(Math.abs(yb - ya), v1 === v0 ? 0 : 1)
      if (!h) return ''
      const rr = Math.min(4, h, bw / 2)
      const up = v1 >= v0
      const d = up
        ? `M${r1(x)},${r1(top + h)}V${r1(top + rr)}Q${r1(x)},${r1(top)} ${r1(x + rr)},${r1(top)}H${r1(x + bw - rr)}Q${r1(x + bw)},${r1(top)} ${r1(x + bw)},${r1(top + rr)}V${r1(top + h)}Z`
        : `M${r1(x)},${r1(top)}V${r1(top + h - rr)}Q${r1(x)},${r1(top + h)} ${r1(x + rr)},${r1(top + h)}H${r1(x + bw - rr)}Q${r1(x + bw)},${r1(top + h)} ${r1(x + bw)},${r1(top + h - rr)}V${r1(top)}Z`
      return `<path d="${d}" fill="${esc(color)}"><title>${esc(t)}</title></path>`
    }
    let marks = ''
    for (let i = 0; i < n; i++) {
      const x0 = L + band * i + (band - (k * bw + (k - 1) * 2)) / 2
      const tip = labels[i] + ' · ' + series.map((s) => `${s.name}: ${fmt(s.values[i] || 0)}`).join(' · ')
      // área de contacto del período completo (más grande que la marca)
      marks += `<rect x="${r1(L + band * i)}" y="${T}" width="${r1(band)}" height="${H - T - B}" class="ch-hit" fill="transparent"><title>${esc(tip)}</title></rect>`
      if (stacked) {
        let p = 0
        let m = 0
        series.forEach((s, j) => {
          const v = s.values[i] || 0
          if (!v) return
          const base = v >= 0 ? p : m
          // 2px de separación entre segmentos apilados
          const gap = j > 0 && Math.abs(base) > 0 ? (v >= 0 ? 1 : -1) * ((2 * (y1 - y0)) / (H - T - B)) : 0
          marks += bar(x0, base + gap, base + v, s.color, `${labels[i]} · ${s.name}: ${fmt(v)}`)
          if (v >= 0) p += v
          else m += v
        })
      } else {
        series.forEach((s, j) => {
          const v = s.values[i]
          if (v == null) return
          marks += bar(x0 + j * (bw + 2), 0, v, s.color, `${labels[i]} · ${s.name}: ${fmt(v)}`)
        })
      }
    }
    // etiqueta selectiva: el último período
    let lastLbl = ''
    if (showLast) {
      const i = n - 1
      if (stacked) {
        const tot = series.reduce((s, x) => s + (x.values[i] || 0), 0)
        lastLbl = `<text x="${r1(L + band * i + band / 2)}" y="${r1(y(Math.max(0, sums[i][0])) - 6)}" class="ch-lbl" font-size="11.5" font-weight="700" text-anchor="end">${esc(fmt(tot))}</text>`
      } else {
        const x0 = L + band * i + (band - (k * bw + (k - 1) * 2)) / 2
        lastLbl = series
          .map((s, j) => {
            const v = s.values[i]
            if (v == null) return ''
            return `<text x="${r1(x0 + j * (bw + 2) + bw / 2)}" y="${r1(v >= 0 ? y(v) - 6 : y(v) + 14)}" class="ch-lbl" font-size="11.5" font-weight="700" text-anchor="middle">${esc(fmt(v))}</text>`
          })
          .join('')
      }
    }
    return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${grid}${xl}${marks}${lastLbl}</svg>`
  }

  /** Líneas de 2px con punto final (anillo del color de la superficie) y su valor. */
  function lines({ labels, series, min, max, fmt = String, axisFmt = fmt, height = 220, width = 720, label = '', endLabels = true }) {
    const W = width
    const H = height
    const L = 52
    const R = endLabels ? 62 : 14
    const T = 16
    const B = 28
    const n = labels.length
    if (!n) return ''
    const vals = series.flatMap((s) => s.values.filter((v) => v != null))
    const ticks = niceTicks(min ?? Math.min(...vals, 0), max ?? Math.max(...vals, 1))
    const y0 = ticks[0]
    const y1 = ticks[ticks.length - 1]
    const x = (i) => L + (n === 1 ? (W - L - R) / 2 : ((W - L - R) * i) / (n - 1))
    const y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0 || 1))
    const grid = ticks
      .map((t) => `<line x1="${L}" x2="${W - R}" y1="${r1(y(t))}" y2="${r1(y(t))}" class="${t === y0 ? 'ch-zero' : 'ch-grid'}" stroke="#c7d0dd"/><text x="${L - 8}" y="${r1(y(t)) + 4}" class="ch-ax" fill="#6b7a90" font-size="11" text-anchor="end">${esc(axisFmt(t))}</text>`)
      .join('')
    const step = Math.ceil(n / Math.max(1, Math.floor((W - L - R) / 46)))
    const xl = labels.map((l, i) => ((i % step === 0 && n - 1 - i >= step) || i === n - 1 ? `<text x="${r1(x(i))}" y="${H - 9}" class="ch-ax" fill="#6b7a90" font-size="11" text-anchor="middle">${esc(l)}</text>` : '')).join('')
    // columnas de contacto: el tooltip lista todas las series del período
    const hits = labels
      .map((l, i) => {
        const w = n === 1 ? W - L - R : (W - L - R) / (n - 1)
        return `<rect x="${r1(x(i) - w / 2)}" y="${T}" width="${r1(w)}" height="${H - T - B}" class="ch-hit" fill="transparent"><title>${esc(l + ' · ' + series.map((s) => `${s.name}: ${s.values[i] == null ? '–' : fmt(s.values[i])}`).join(' · '))}</title></rect>`
      })
      .join('')
    const ends = []
    const paths = series
      .map((s) => {
        let d = ''
        let pen = false
        s.values.forEach((v, i) => {
          if (v == null) return (pen = false)
          d += (pen ? 'L' : 'M') + r1(x(i)) + ',' + r1(y(v))
          pen = true
        })
        let li = -1
        s.values.forEach((v, i) => v != null && (li = i))
        if (li < 0) return ''
        ends.push({ s, y: y(s.values[li]), x: x(li), v: s.values[li] })
        return `<path d="${d}" fill="none" stroke="${esc(s.color)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${r1(x(li))}" cy="${r1(y(s.values[li]))}" r="4.5" fill="${esc(s.color)}" class="ch-dot"/>`
      })
      .join('')
    // etiquetas finales: si chocan, se separan apenas lo justo (2 series)
    let lbl = ''
    if (endLabels) {
      ends.sort((a, b) => b.y - a.y)
      const shown = []
      for (const e of ends) {
        const prev = shown[shown.length - 1]
        if (prev && fmt(prev.v) === fmt(e.v) && Math.abs(prev.y - e.y) < 13) continue
        if (prev && prev.y - e.y < 13) e.y = prev.y - 13
        shown.push(e)
      }
      lbl = shown.map((e) => `<text x="${r1(e.x + 9)}" y="${r1(e.y + 4)}" class="ch-lbl" font-size="11.5" font-weight="700">${esc(fmt(e.v))}</text>`).join('')
    }
    return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${grid}${xl}${paths}${lbl}${hits}</svg>`
  }

  /** Barras horizontales divergentes desde cero, una sola escala (HTML). */
  function diverging(items, { fmt = String } = {}) {
    if (!items.length) return ''
    const negMax = Math.max(0, ...items.map((a) => -a.v))
    const posMax = Math.max(0, ...items.map((a) => a.v))
    const span = negMax + posMax || 1
    const z = (negMax / span) * 100
    const both = negMax > 0
    return `<div class="ch-div">${items
      .map((a) => {
        const w = (Math.abs(a.v) / span) * 100
        const mark =
          a.v >= 0
            ? `<i class="pos" style="left:${z}%;width:${w}%"></i><b style="left:calc(${z + w}% + 6px)">${esc(fmt(a.v))}</b>`
            : `<i class="neg" style="left:${z - w}%;width:${w}%"></i><b style="right:calc(${100 - z + w}% + 6px)">${esc(fmt(a.v))}</b>`
        const tag = a.go ? 'button' : 'div'
        return `<${tag}${a.go ? ` type="button" data-go="${MDA.U.json(a.go)}"` : ''} class="ch-drow" title="${esc(a.title || a.name)}"><span class="ch-dname">${esc(a.name)}</span><span class="ch-trk${both ? ' both' : ''}"><u style="left:${z}%"></u>${mark}</span></${tag}>`
      })
      .join('')}</div>`
  }

  /** Leyenda: cuadro para barras, línea corta para líneas. */
  const legend = (items) =>
    `<div class="ch-leg">${items.map((it) => `<span><i class="${it.line ? 'ln' : ''}" style="background:${esc(it.color)}"></i>${esc(it.name)}</span>`).join('')}</div>`

  MDA.Charts = { niceTicks, columns, lines, diverging, legend }
})((window.MDA = window.MDA || {}))
