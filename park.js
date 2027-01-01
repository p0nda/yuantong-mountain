import { DEM, BASE_ELEVATION } from './dem-data.js'
import {
  ORIGIN,
  TOUR_ROUTE,
  PATHS,
  STOPS,
  MONKEY_HILL,
  WATER,
  MONUMENTS,
  RIDES,
  ENCLOSURES,
} from './park-data.js'

export const origin = ORIGIN
export { BASE_ELEVATION }

// Shared 2D polygon helpers used by terrain pads, monkey hill, wildlife, and QA checks.
export function pip(x, z, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i],
      [xj, zj] = poly[j]
    if (
      zi > z !== zj > z &&
      x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi
    )
      inside = !inside
  }
  return inside
}

export function polyEdgeDist(x, z, poly) {
  let min = Infinity
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i]
    const [bx, bz] = poly[(i + 1) % poly.length]
    const dx = bx - ax,
      dz = bz - az
    const t = Math.max(
      0,
      Math.min(
        1,
        ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-12),
      ),
    )
    const d = Math.hypot(x - ax - t * dx, z - az - t * dz)
    if (d < min) min = d
  }
  return min
}

// Negative inside polygon, positive outside polygon.
export function signedPolyDist(x, z, poly) {
  const d = polyEdgeDist(x, z, poly)
  return pip(x, z, poly) ? -d : d
}

// Bilinear sampling from real AWS Terrarium z=15 DEM (relative to BASE_ELEVATION = 1888 m).
export function rawDemHeight(x, z) {
  const fx = Math.max(0, Math.min(DEM.nx - 1.001, (x - DEM.x0) / DEM.step))
  const fz = Math.max(0, Math.min(DEM.nz - 1.001, (z - DEM.z0) / DEM.step))
  const i = Math.floor(fx),
    j = Math.floor(fz)
  const tx = fx - i,
    tz = fz - j
  const at = (a, b) => DEM.data[b * DEM.nx + a] * 0.1
  const v =
    (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - tz) +
    (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * tz
  // Keep distant off-park edges from dropping abruptly into urban valleys below 1892 m.
  return Math.max(4, v)
}

function meanEdgeHeight(poly) {
  let sum = 0
  for (const [x, z] of poly) sum += rawDemHeight(x, z)
  return sum / poly.length
}

function smooth01(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

// Level architectural/water pads derived directly from real rim elevations.
export const LEVELS = {
  monkeyDeck: meanEdgeHeight(MONKEY_HILL.wall),
  pondWater:
    Math.min(...WATER.pond.pts.map(([x, z]) => rawDemHeight(x, z))) - 0.15,
  ferris: rawDemHeight(...RIDES.ferris.pos),
  swing: rawDemHeight(...RIDES.swing.pos),
  tomb: rawDemHeight(...MONUMENTS.tomb.center),
  dianxi: rawDemHeight(...MONUMENTS.dianxi.center),
  elephantPad: meanEdgeHeight(ENCLOSURES.elephant_main.pts),
  rhinoPad: meanEdgeHeight(ENCLOSURES.rhino.pts),
  giraffePad: meanEdgeHeight(ENCLOSURES.giraffe.pts),
}

// At the resolution of the source DEM the roofs and tree crowns can appear
// as ground. Level the exhibit interiors, retaining the slopes between them.
const pads = [
  [ENCLOSURES.elephant_main, 28],
  [ENCLOSURES.elephant_west, null],
  [ENCLOSURES.giraffe, 17.1],
  [ENCLOSURES.rhino, 30.2],
  ...ENCLOSURES.carnivore.map((enc) => [enc, null]),
].map(([enc, level]) => {
  const { pts } = enc,
    xs = pts.map((p) => p[0]),
    zs = pts.map((p) => p[1])
  return {
    pts,
    level: level ?? meanEdgeHeight(pts),
    left: Math.min(...xs) - 12,
    right: Math.max(...xs) + 12,
    top: Math.min(...zs) - 12,
    bottom: Math.max(...zs) + 12,
  }
})
const [ex, ez] = MONUMENTS.gates.east_outer.pos
export const plazaLevel = rawDemHeight(ex, ez) - 0.55
export function height(x, z) {
  let h = rawDemHeight(x, z)

  // Monkey Hill outer promenade rim stays flat for clean retaining wall & moat drop.
  const md =
    Math.abs(x - MONKEY_HILL.center[0]) < 35 &&
    Math.abs(z - MONKEY_HILL.center[1]) < 35
      ? signedPolyDist(x, z, MONKEY_HILL.wall)
      : Infinity
  if (md < 9.5) {
    const w = 1 - smooth01(3.8, 9.5, md)
    h = h * (1 - w) + LEVELS.monkeyDeck * w
  }

  // Waterfowl Pond basin sits smoothly below pondWater surface.
  const pd =
    x > 310 && x < 397 && z > 115 && z < 208
      ? signedPolyDist(x, z, WATER.pond.pts)
      : Infinity
  if (pd < 6) {
    if (pd < 0) {
      const depth = 0.25 + 1.15 * smooth01(0, 5.5, -pd)
      h = LEVELS.pondWater - depth
    } else {
      const w = 1 - smooth01(0.8, 6, pd)
      h = h * (1 - w) + (LEVELS.pondWater + 0.42) * w
    }
  }

  // Flat ride pads for 42m Ferris Wheel & Swing Carousel.
  const fd = Math.hypot(x - RIDES.ferris.pos[0], z - RIDES.ferris.pos[1])
  if (fd < 18) {
    const w = 1 - smooth01(10.5, 18, fd)
    h = h * (1 - w) + LEVELS.ferris * w
  }
  const sd = Math.hypot(x - RIDES.swing.pos[0], z - RIDES.swing.pos[1])
  if (sd < 14) {
    const w = 1 - smooth01(8, 14, sd)
    h = h * (1 - w) + LEVELS.swing * w
  }

  // Level terraces for Tang Jiyao Tomb & Dianxi War Memorial.
  const td = Math.hypot(
    x - MONUMENTS.tomb.center[0],
    z - MONUMENTS.tomb.center[1],
  )
  if (td < 19) {
    const w = 1 - smooth01(12.5, 19, td)
    h = h * (1 - w) + LEVELS.tomb * w
  }
  const dd = Math.hypot(
    x - MONUMENTS.dianxi.center[0],
    z - MONUMENTS.dianxi.center[1],
  )
  if (dd < 14) {
    const w = 1 - smooth01(7.5, 14, dd)
    h = h * (1 - w) + LEVELS.dianxi * w
  }

  if (z < 0) {
    let nearest = 12,
      level = h
    for (const b of pads) {
      if (x < b.left || x > b.right || z < b.top || z > b.bottom) continue
      const d = signedPolyDist(x, z, b.pts)
      if (d < nearest) {
        nearest = d
        level = b.level
      }
    }
    if (nearest < 12) h = level + (h - level) * smooth01(2.2, 12, nearest)
  }
  // A paved forecourt and a flight of steps seen in both east gate photos.
  if (z > 292 && z < 363 && Math.abs(x - ex) < 40) {
    const localZ = (x - ex) * Math.sin(0.115) + (z - ez) * Math.cos(0.115)
    const plaza = plazaLevel + 1.12 * (1 - smooth01(4.5, 7.5, localZ))
    const w =
      (1 - smooth01(22, 37, Math.abs(x - ex))) *
      (1 - smooth01(19, 29, Math.abs(z - ez - 7)))
    h += w * (plaza - h)
  }
  return h
}

export function rawElevation(x, z) {
  return BASE_ELEVATION + height(x, z)
}

// The white main entrance is on the street. The roof 100 m up the walk
// belongs to the ticket checkpoint. Start in the plaza and use the two
// existing entrance lanes for the approach and return respectively.
const path = (id) => PATHS.find((p) => p.id === id).pts
const lane = path(1254790744)
const street = path(37277942)
const plaza = [ex + 2.2, ez + 19.5]
const approach = [
  plaza,
  ...street.slice(-3),
  lane[4],
  ...path(1031908310).slice(0, -1),
]
export const circuit = [
  ...approach,
  ...TOUR_ROUTE,
  ...lane.slice(1),
  ...street.slice(-3, -1).reverse(),
]
// Existing stops keep their source route vertices. New observation points
// use vertices on that same walk and aim inside the mapped enclosure.
function view(id, name, anchor, look, lookH, zoom) {
  // A regenerated path can have more vertices. Keep the viewing position
  // tied to the closest mapped vertex instead of an array index.
  const distance = ([x, z]) => Math.hypot(x - anchor[0], z - anchor[1])
  const idx = TOUR_ROUTE.reduce(
    (best, p, i) => (distance(p) < distance(TOUR_ROUTE[best]) ? i : best),
    0,
  )
  const [x, z] = TOUR_ROUTE[idx]
  return {
    id,
    name,
    x,
    z,
    look,
    lookH,
    zoom,
    routeIndex: idx,
    category: '动物观察',
    reference: true,
  }
}
const optics = {
  hill: { focusH: 2.2, framing: 1.62 },
  tomb: { focusPoint: [-239.5, -1.1], focusH: 2.38, framing: 0.87 },
  gate: { framing: 0.82 },
  east: { framing: 0.88 },
  elephant: { look: [-234, -153.5], lookH: 1.1, zoom: 1.47 },
  rhino: { look: [76, -63.4], lookH: 0.56, zoom: 1.92 },
  monkey: { lookH: 1.35, zoom: 0.91 },
  pond: { lookH: 1.4, zoom: 1.35 },
}
export const walkStops = [
  {
    ...STOPS[0],
    ...optics.east,
    x: plaza[0],
    z: plaza[1],
    look: [ex, ez],
    lookH: 4.05,
    category: '东门广场',
    note: '东门 node/441125429，检票棚 way/1568685088',
  },
  ...[
    ...STOPS.slice(1),
    view('lion', '非洲狮', [-134.9, -155.2], [-132, -143], 0.87, 2.7),
    view('tiger', '白虎', [-89.2, -151.7], [-85, -135.2], 0.81, 2.85),
    view('giraffe', '长颈鹿馆', [154.5, -92.7], [160, -105], 2.3, 1.11),
  ]
    .map((s) => ({
      ...s,
      ...optics[s.id],
      routeIndex: s.routeIndex + approach.length,
    }))
    .sort((a, b) => a.routeIndex - b.routeIndex),
]
export const stops = walkStops
export const study = stops.find((s) => s.isMonkey)
