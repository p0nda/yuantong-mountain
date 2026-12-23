import { landmarks } from './landmarks.js'
import { walkStops } from './park.js'

// The grid has the same metre scale on both axes. Do not draw a park
// boundary by joining the peripheral points: the source only contains POIs.
export function mapSvg(route) {
  const line = route
    .getSpacedPoints(750)
    .map((p) => p.x.toFixed(1) + ',' + p.z.toFixed(1))
    .join(' ')
  return `<svg viewBox="-638 -405 988 699" xmlns="http://www.w3.org/2000/svg" aria-label="上北下南，网格间距100米">
 <defs><pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#a1baa9" stroke-width="1.5"/></pattern></defs>
 <rect x="-638" y="-405" width="988" height="699" fill="#eef3ea"/>
 <rect x="-638" y="-405" width="988" height="699" fill="url(#grid)"/>
 <g fill="#2d524c" font-size="25"><text x="239" y="-342">↑ 北</text>
 <path d="M-582 218v12h100v-12" fill="none" stroke="#2d524c" stroke-width="4"/><text x="-578" y="264">100 m</text></g>
 <polyline class="walk" stroke="#987453" fill="none" stroke-width="4" stroke-dasharray="8 8" points="${line}"/>
 ${landmarks.map((p) => `<circle cx="${p.xy[0]}" cy="${p.xy[1]}" r="6" fill="#387864"><title>${p.name} · 表中第 ${p.row} 行</title></circle>`).join('')}
 <g fill="#3e5c50" font-size="23" stroke="#eef3ea" stroke-width="6" paint-order="stroke">
 <text x="-608" y="-39">会泽亭</text><text x="-459" y="-129">唐继尧墓</text><text x="-360" y="-363">斑马</text><text x="-290" y="-195">猛兽区</text>
 <text x="-380" y="6">鸟园</text><text x="98" y="-128">轩舜游乐园</text><text x="72" y="102">鹤鸣园</text><text x="98" y="32">明城墙残段</text></g>
 ${walkStops
   .map(
     (s, i) => `<g data-stop="${i}" transform="translate(${s.look})">
 <circle r="22" fill="${s.reference ? '#15544c' : '#ac5540'}" stroke="#fffdf2" stroke-width="3"/>
 <text fill="white" y="8" text-anchor="middle" font-size="24">${i + 1}</text><title>${s.name}</title></g>`,
   )
   .join('')}
 <circle id="dot" r="11" stroke="#fff" stroke-width="4" fill="#1d67c0" pointer-events="none" visibility="hidden"/>
 </svg>`
}
export function measurements(root) {
  const a = root.querySelector('#from'),
    b = root.querySelector('#to')
  const sorted = [...landmarks].sort((p, q) =>
    p.name.localeCompare(q.name, 'zh'),
  )
  for (const menu of [a, b])
    for (const p of sorted) menu.add(new Option(p.name, p.row))
  a.value = 718
  b.value = 369
  const ring = () => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    g.setAttribute('r', 28)
    g.setAttribute('fill', 'none')
    g.setAttribute('stroke', '#e09b27')
    g.setAttribute('stroke-width', 4)
    g.setAttribute('pointer-events', 'none')
    root.querySelector('svg').append(g)
    return g
  }
  const rings = [ring(), ring()]
  const update = () => {
    const [[x, z], [u, v]] = [a, b].map((m, i) => {
      const p = landmarks.find((p) => p.row === Number(m.value))
      rings[i].setAttribute('cx', p.xy[0])
      rings[i].setAttribute('cy', p.xy[1])
      return p.xy
    })
    root.querySelector('output').textContent =
      '两点直线约 ' + Math.round(Math.hypot(x - u, z - v)) + ' 米'
  }
  a.onchange = b.onchange = update
  const toggle = root.querySelector('#measure')
  toggle.ontoggle = () => {
    update()
    rings.forEach((g) => (g.style.display = toggle.open ? '' : 'none'))
  }
  rings.forEach((g) => (g.style.display = 'none'))
  update()
}

// In measurement mode all historical POIs are selectable, including those
// under station badges. Identical or tightly spaced records remain in menus.
export function inspectPoints(root, route, inspect) {
  const panel = root.querySelector('#measure')
  const svg = root.querySelector('svg')
  const line = svg.querySelector('.walk')
  const a = root.querySelector('#from'),
    b = root.querySelector('#to')
  const ruler = document.createElementNS(svg.namespaceURI, 'line')
  ruler.setAttribute('stroke', '#c57816')
  ruler.setAttribute('stroke-width', '4')
  ruler.setAttribute('stroke-dasharray', '9 4')
  ruler.setAttribute('pointer-events', 'none')
  line.after(ruler)
  const sampleCount = Math.ceil(route.getLength() * 2)
  const samples = route.getSpacedPoints(sampleCount)
  let next = a
  function selected(menu) {
    return landmarks.find((p) => p.row === Number(menu.value))
  }
  function viewpoint(point) {
    let best = Infinity,
      m = 0
    for (const [i, p] of samples.entries()) {
      const distance = Math.hypot(p.x - point.xy[0], p.z - point.xy[1])
      if (distance < best) {
        best = distance
        m = (i * route.getLength()) / sampleCount
      }
    }
    return { point, m, offset: best }
  }
  function updateLine() {
    const start = selected(a),
      end = selected(b)
    for (const [name, val] of Object.entries({
      x1: start.xy[0],
      y1: start.xy[1],
      x2: end.xy[0],
      y2: end.xy[1],
    }))
      ruler.setAttribute(name, val)
    ruler.setAttribute('visibility', panel.open ? 'visible' : 'hidden')
    svg.classList.toggle('picking', panel.open)
    const info = viewpoint(end)
    root.querySelector('#row').textContent =
      '五华区2.xlsx　第 ' +
      end.row +
      ' 行　·　距模拟步道中心约 ' +
      Math.round(info.offset) +
      ' 米'
    root.querySelector('#locate').onclick = () => inspect(info)
  }
  panel.addEventListener('toggle', updateLine)
  for (const field of [a, b]) field.addEventListener('change', updateLine)
  svg.addEventListener(
    'click',
    (e) => {
      if (!panel.open) return
      const mouse = new DOMPoint(e.clientX, e.clientY).matrixTransform(
        svg.getScreenCTM().inverse(),
      )
      const dist = (p) => Math.hypot(p.xy[0] - mouse.x, p.xy[1] - mouse.y)
      const nearest = landmarks.reduce((best, p) =>
        dist(p) < dist(best) ? p : best,
      )
      if (dist(nearest) > 32) return
      next.value = nearest.row
      next.dispatchEvent(new Event('change'))
      next = next === a ? b : a
    },
    true,
  )
  updateLine()
}

// Label the simulation parameters in world space. Endpoints follow the
// circle edges during rotation; the length is never inferred from pixels.
export function studyRuler(sceneParams) {
  const { islandRadius, ditchWidth, islandLevel } = sceneParams
  const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  overlay.id = 'study-ruler'
  overlay.setAttribute('aria-label', '猴山假设尺寸')
  overlay.innerHTML = [0, 1]
    .map(
      () =>
        '<g><path stroke="#fff9e8" fill="none" stroke-width="2"/><rect fill="#123f38" rx="7" width="114" height="28"/><text text-anchor="middle" fill="white" font-size="13"/></g>',
    )
    .join('')
  document.body.prepend(overlay)
  let shown = false
  return (camera, centre, visible) => {
    if (!visible) {
      if (shown) overlay.style.display = 'none'
      shown = false
      return
    }
    overlay.style.display = 'block'
    shown = true
    const point = (x, z) => {
      const p = camera.position
        .clone()
        .set(centre[0] + x, islandLevel, centre[1] + z)
        .project(camera)
      return [((1 + p.x) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2]
    }
    function mark(i, [x, y], [u, v], text) {
      const [path, box, label] = overlay.children[i].children
      path.setAttribute(
        'd',
        'M' +
          x +
          ' ' +
          y +
          'L' +
          u +
          ' ' +
          v +
          ' M' +
          x +
          ' ' +
          (y - 6) +
          'v12 M' +
          u +
          ' ' +
          (v - 6) +
          'v12',
      )
      const mx = Math.max(58, Math.min(innerWidth - 58, (x + u) / 2)),
        my = (y + v) / 2 - (i ? 30 : 0)
      box.setAttribute('x', mx - 57)
      box.setAttribute('y', my - 14)
      label.setAttribute('x', mx)
      label.setAttribute('y', my + 5)
      label.textContent = text
    }
    mark(
      0,
      point(-islandRadius, 0),
      point(islandRadius, 0),
      '假设岛径 ' + 2 * islandRadius + ' 米',
    )
    const r = islandRadius / Math.sqrt(2),
      R = (islandRadius + ditchWidth) / Math.sqrt(2)
    mark(1, point(r, -r), point(R, -R), '假设沟宽 ' + ditchWidth + ' 米')
  }
}
