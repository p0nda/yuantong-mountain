import { DEM, BASE_ELEVATION } from './dem-data.js'
import {
  ORIGIN,
  TOUR_ROUTE,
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
      Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-12)),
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
  pondWater: Math.min(...WATER.pond.pts.map(([x, z]) => rawDemHeight(x, z))) - 0.15,
  ferris: rawDemHeight(...RIDES.ferris.pos),
  swing: rawDemHeight(...RIDES.swing.pos),
  tomb: rawDemHeight(...MONUMENTS.tomb.center),
  dianxi: rawDemHeight(...MONUMENTS.dianxi.center),
  elephantPad: meanEdgeHeight(ENCLOSURES.elephant_main.pts),
  rhinoPad: meanEdgeHeight(ENCLOSURES.rhino.pts),
  giraffePad: meanEdgeHeight(ENCLOSURES.giraffe.pts),
}

export function height(x, z) {
  let h = rawDemHeight(x, z)

  // Monkey Hill outer promenade rim stays flat for clean retaining wall & moat drop.
  const md = signedPolyDist(x, z, MONKEY_HILL.wall)
  if (md < 9.5) {
    const w = 1 - smooth01(3.8, 9.5, md)
    h = h * (1 - w) + LEVELS.monkeyDeck * w
  }

  // Waterfowl Pond basin sits smoothly below pondWater surface.
  const pd = signedPolyDist(x, z, WATER.pond.pts)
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

  return h
}

export function rawElevation(x, z) {
  return BASE_ELEVATION + height(x, z)
}

export const circuit = TOUR_ROUTE
export const walkStops = STOPS
export const stops = STOPS
export const study = STOPS.find((s) => s.isMonkey)
