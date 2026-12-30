import { landmarks } from './landmarks.js'
import { walkStops } from './park.js'
import {
  ZOO_BOUNDARY,
  CONTOURS,
  WATER,
  ENCLOSURES,
  PATHS,
  MONKEY_HILL,
  RIDES,
  MONUMENTS,
} from './park-data.js'

const polyStr = (pts) =>
  pts.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(' ')

// True 1:1 cartographic park map sharing the exact metric coordinates of the 3D scene.
// © OpenStreetMap contributors, ODbL 1.0 | DEM: AWS Terrarium z=15
export function mapSvg(route) {
  const tour = route
    .getSpacedPoints(800)
    .map((p) => p.x.toFixed(1) + ',' + p.z.toFixed(1))
    .join(' ')

  const contourSvg = CONTOURS.map((c) =>
    c.lines
      .map(
        (ln) =>
          `<polyline fill="none" stroke="${c.ele % 10 === 0 ? '#9ab19e' : '#bfd1c2'}" stroke-width="${c.ele % 10 === 0 ? 1.5 : 1}" points="${polyStr(ln)}"/>`,
      )
      .join(''),
  ).join('')

  const encPolys = [
    [ENCLOSURES.peacock.pts, '#d9e5cf', '#9cb491'],
    [ENCLOSURES.aviary.pts, '#dce6d8', '#8ca48d'],
    [ENCLOSURES.elephant_main.pts, '#e6d8c3', '#ab9577'],
    [ENCLOSURES.elephant_west.pts, '#e6d8c3', '#ab9577'],
    [ENCLOSURES.rhino.pts, '#e6d8c3', '#ab9577'],
    [ENCLOSURES.giraffe.pts, '#e7dbc6', '#b09a78'],
    [ENCLOSURES.panda.pts, '#dce6cf', '#93a884'],
    [ENCLOSURES.reptile.pts, '#dedbd0', '#969386'],
    ...ENCLOSURES.carnivore.map((c) => [c.pts, '#e3d1c2', '#a8846f']),
  ]
    .map(
      ([pts, fill, stroke]) =>
        `<polygon points="${polyStr(pts)}" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>`,
    )
    .join('')

  const pathSvg = PATHS.map((p) => {
    const stroke =
      p.kind === 'steps' ? '#b88c66' : p.kind === 'main' ? '#fffcf4' : '#e9e4d7'
    const width = p.kind === 'main' ? 3.2 : p.kind === 'steps' ? 2.4 : 1.7
    const dash = p.kind === 'steps' ? ' stroke-dasharray="3 2"' : ''
    return `<polyline fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dash} points="${polyStr(p.pts)}"/>`
  }).join('')

  const tombC = MONUMENTS.tomb.center
  return `<svg viewBox="-520 -345 1040 712" xmlns="http://www.w3.org/2000/svg" aria-label="昆明动物园 米制导览地图，上北下南，网格间距100米">
 <defs><pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="#c3d4c6" stroke-width="1"/></pattern></defs>
 <rect x="-520" y="-345" width="1040" height="712" fill="#e7efe5"/>
 <rect x="-520" y="-345" width="1040" height="712" fill="url(#grid)"/>
 <polygon points="${polyStr(ZOO_BOUNDARY)}" fill="#d3e3d0" stroke="#537961" stroke-width="3"/>
 ${contourSvg}
 <polygon points="${polyStr(RIDES.zone)}" fill="#ebd9c7" stroke="#c7a585" stroke-width="1.4" opacity="0.85"/>
 ${encPolys}
 <polygon points="${polyStr(WATER.pond.pts)}" fill="#9ec6cc" stroke="#5e8d95" stroke-width="1.6"/>
 <polygon points="${polyStr(MONUMENTS.dianxi_plaza.pts)}" fill="#dcd7cd" stroke="#9d9689" stroke-width="1.2"/>
 <circle cx="${tombC[0]}" cy="${tombC[1]}" r="${MONUMENTS.tomb.radius}" fill="#c9cbc5" stroke="#6f736d" stroke-width="2"/>
 <polygon points="${polyStr(MONKEY_HILL.wall)}" fill="#cad2d0" stroke="#425855" stroke-width="2"/>
 <polygon points="${polyStr(MONKEY_HILL.rock)}" fill="#99968d" stroke="#58554e" stroke-width="1.5"/>
 ${pathSvg}
 <polyline class="walk" stroke="#9c6838" fill="none" stroke-width="3.4" stroke-dasharray="8 7" opacity="0.92" points="${tour}"/>
 <g fill="#2b524a" font-size="22" font-weight="600">
  <text x="415" y="-295">↑ 北</text>
  <path d="M-470 285v12h100v-12" fill="none" stroke="#2b524a" stroke-width="3.5"/>
  <text x="-462" y="328">100 m</text>
 </g>
 <g fill="#314e44" font-size="18" stroke="#e7efe5" stroke-width="4.5" paint-order="stroke">
  <text x="-385" y="-4">孔雀园</text>
  <text x="-250" y="-198">大象馆</text>
  <text x="-208" y="-30">游乐园</text>
  <text x="-284" y="45">唐继尧墓</text>
  <text x="-94" y="-199">猛兽区</text>
  <text x="120" y="-137">长颈鹿馆</text>
  <text x="58" y="-92">犀牛馆</text>
  <text x="184" y="-30">圆通花潮</text>
  <text x="355" y="25">猴山</text>
  <text x="274" y="196">水禽池</text>
  <text x="410" y="298">东门</text>
  <text x="20" y="-190">北门</text>
  <text x="372" y="128">明城墙</text>
  <text x="199" y="63">抗战纪念碑</text>
  <text x="22" y="117">石牌坊</text>
 </g>
 ${landmarks.map((p) => `<circle cx="${p.xy[0].toFixed(1)}" cy="${p.xy[1].toFixed(1)}" r="5" fill="#2c7a62"><title>${p.name} · 五华区2.xlsx 第 ${p.row} 行</title></circle>`).join('')}
 ${walkStops
   .map(
     (s, i) => `<g data-stop="${i}" transform="translate(${s.x} ${s.z})">
 <circle r="19" fill="${s.isMonkey ? '#9c4e38' : '#145247'}" stroke="#fffdf4" stroke-width="2.6"/>
 <text fill="white" y="6.5" text-anchor="middle" font-size="19" font-weight="600">${i + 1}</text><title>${s.name}</title></g>`,
   )
   .join('')}
 <circle id="dot" r="10" stroke="#fff" stroke-width="3.5" fill="#1d67c0" pointer-events="none" visibility="hidden"/>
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
    g.setAttribute('r', 24)
    g.setAttribute('fill', 'none')
    g.setAttribute('stroke', '#e09b27')
    g.setAttribute('stroke-width', 3.5)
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

export function inspectPoints(root, route, inspect) {
  const panel = root.querySelector('#measure')
  const svg = root.querySelector('svg')
  const line = svg.querySelector('.walk')
  const a = root.querySelector('#from'),
    b = root.querySelector('#to')
  const ruler = document.createElementNS(svg.namespaceURI, 'line')
  ruler.setAttribute('stroke', '#c57816')
  ruler.setAttribute('stroke-width', '3.5')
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
      ' 行　·　距主游线中心约 ' +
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

// Project real OSM double-contour dimension lines directly onto Monkey Hill overhead view.
export function studyRuler(info) {
  const {
    wallLen,
    rockLen,
    rockWid,
    moatMin,
    moatMax,
    axisRad,
    wallRel,
    rockRel,
  } = info
  const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  overlay.id = 'study-ruler'
  overlay.setAttribute('aria-label', '猴山地图双轮廓尺寸')
  overlay.innerHTML = [0, 1, 2]
    .map(
      () =>
        '<g><path stroke="#fff9e8" fill="none" stroke-width="2.2"/><rect fill="#123f38e8" rx="7" width="154" height="28"/><text text-anchor="middle" fill="white" font-size="12.5"/></g>',
    )
    .join('')
  document.body.prepend(overlay)
  let shown = false
  const ux = Math.cos(axisRad),
    uz = Math.sin(axisRad)
  const vx = -uz,
    vz = ux
  // Draw dimension lines through the full projected extents of the two
  // outlines. Coordinates are local to the centre of the retaining wall.
  function span(poly) {
    const along = poly.map(([x, z]) => x * ux + z * uz)
    return [Math.min(...along), Math.max(...along)]
  }
  const [w0, w1] = span(wallRel),
    [r0, r1] = span(rockRel)
  const rim = wallRel.reduce((a, b) => (a[0] > b[0] ? a : b))
  const edge = rockRel.reduce((a, b) =>
    Math.hypot(a[0] - rim[0], a[1] - rim[1]) <
    Math.hypot(b[0] - rim[0], b[1] - rim[1])
      ? a
      : b,
  )
  return (camera, centre, deckY, visible) => {
    if (!visible) {
      if (shown) overlay.style.display = 'none'
      shown = false
      return
    }
    overlay.style.display = 'block'
    shown = true
    const project = (x, y, z) => {
      const p = camera.position
        .clone()
        .set(centre[0] + x, deckY + y, centre[1] + z)
        .project(camera)
      return [((1 + p.x) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2]
    }
    function mark(i, [x, y], [u, v], text, dyLabel = 0) {
      const [path, box, label] = overlay.children[i].children
      path.setAttribute(
        'd',
        `M${x} ${y} L${u} ${v} M${x} ${y - 6}v12 M${u} ${v - 6}v12`,
      )
      const mx = Math.max(82, Math.min(innerWidth - 82, (x + u) / 2))
      const my = Math.max(24, Math.min(innerHeight - 90, (y + v) / 2 + dyLabel))
      box.setAttribute('x', mx - 77)
      box.setAttribute('y', my - 14)
      label.setAttribute('x', mx)
      label.setAttribute('y', my + 4.5)
      label.textContent = text
    }
    // 1. Major axis of outer retaining wall (44.8 m)
    const offV = 14.5
    mark(
      0,
      project(w0 * ux - offV * vx, 0.2, w0 * uz - offV * vz),
      project(w1 * ux - offV * vx, 0.2, w1 * uz - offV * vz),
      `挡墙长约 ${wallLen} 米`,
      -18,
    )
    // 2. Inner karst rock island footprint (37.6 x 17.9 m)
    mark(
      1,
      project(r0 * ux, 2.2, r0 * uz),
      project(r1 * ux, 2.2, r1 * uz),
      `岩体约 ${rockLen}×${rockWid} 米`,
      0,
    )
    // 3. Moat width (3.2 - 3.8 m) across SE wall segment
    mark(
      2,
      project(rim[0], 0.1, rim[1]),
      project(edge[0], 0.1, edge[1]),
      `隔离沟 ${moatMin}–${moatMax} 米`,
      22,
    )
  }
}
