import { rockSurface, concreteSurface } from './karst-material.js'
import { buildClimbingFrames, buildSafetyRail } from './hill-details.js'
import * as T from 'three'
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js'
import { grain, hide } from './materials.js'
import { MONKEY_HILL } from './park-data.js'
import { LEVELS, pip, signedPolyDist } from './park.js'

// 1:1 OpenStreetMap double contours for Kunming Zoo Monkey Hill:
// - Outer retaining wall: way/1137593421 (44.8 x 24.9 m, 833 m2)
// - Inner rock mass:      way/1254790749 (37.6 x 17.9 m, 485 m2)
// - Plan gap between contours:  3.2 - 3.8 m (median 3.5 m)
// © OpenStreetMap contributors, ODbL 1.0
const [cx, cz] = MONKEY_HILL.center
const rel = (poly) => poly.map(([x, z]) => [x - cx, z - cz])

export const MONKEY_INFO = Object.freeze({
  ...MONKEY_HILL.metrics,
  center: MONKEY_HILL.center,
  wall: MONKEY_HILL.wall,
  rock: MONKEY_HILL.rock,
  wallRel: rel(MONKEY_HILL.wall),
  rockRel: rel(MONKEY_HILL.rock),
  ditchDepth: 3.4,
  summit: 1.5, // local relief and installation heights are estimated from photographs
  deckOffset: 0.06,
  islandOffset: -0.95, // exposed earth of the southeast platform
  railHeight: 0.98,
})

// Backward-compatible alias for imports expecting MONKEY_STUDY
export const MONKEY_STUDY = MONKEY_INFO

export function isInsideMonkeyWall(x, z) {
  return pip(x, z, MONKEY_HILL.wall)
}

const V = T.Vector3

function mesh(root, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat)
  m.castShadow = m.receiveShadow = true
  root.add(m)
  m.position.set(x, y, z)
  return m
}

// Convert local (x, z) polygon into ShapeGeometry lying flat in XZ at y.
// Note: rotateX(-PI/2) maps (sx, sy, 0) -> (sx, 0, -sy), so negate z when building Shape.
function flatPolyGeo(pts, y, repeat = 10) {
  const shape = new T.Shape()
  pts.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z)
    else shape.lineTo(x, -z)
  })
  shape.closePath()
  const geo = new T.ShapeGeometry(shape, 1)
  geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position
  const uv = geo.attributes.uv
  for (let i = 0; i < p.count; i++) {
    p.setY(i, y)
    uv.setXY(i, p.getX(i) / repeat, p.getZ(i) / repeat)
  }
  geo.computeVertexNormals()
  return geo
}

// Build vertical ribbon wall around a closed (x, z) polygon from yBottom to yTop.
function wallRibbon(pts, yBottom, yTop, uvScale = 6, flipOut = false) {
  const pos = [],
    uv = [],
    idx = []
  let dist = 0
  const n = pts.length
  for (let i = 0; i <= n; i++) {
    const [x, z] = pts[i % n]
    if (i > 0) {
      const [px, pz] = pts[i - 1]
      dist += Math.hypot(x - px, z - pz)
    }
    pos.push(x, yBottom, z, x, yTop, z)
    uv.push(dist / uvScale, 0, dist / uvScale, (yTop - yBottom) / uvScale)
    if (i < n) {
      const k = i * 2
      if (flipOut) idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
      else idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// Offset polygon outward by `offset` metres using mitered bisector normals.
function offsetPoly(pts, offset) {
  const n = pts.length
  // Determine winding in (x, z): signed area > 0 means CCW in math coords (x right, z up)
  let area = 0
  for (let i = 0; i < n; i++) {
    const [ax, az] = pts[i]
    const [bx, bz] = pts[(i + 1) % n]
    area += ax * bz - bx * az
  }
  const sgn = area > 0 ? 1 : -1
  return pts.map((p, i) => {
    const prev = pts[(i - 1 + n) % n]
    const next = pts[(i + 1) % n]
    const d1x = p[0] - prev[0],
      d1z = p[1] - prev[1]
    const l1 = Math.hypot(d1x, d1z) || 1
    const n1x = (sgn * d1z) / l1,
      n1z = (-sgn * d1x) / l1
    const d2x = next[0] - p[0],
      d2z = next[1] - p[1]
    const l2 = Math.hypot(d2x, d2z) || 1
    const n2x = (sgn * d2z) / l2,
      n2z = (-sgn * d2x) / l2
    let bx = n1x + n2x,
      bz = n1z + n2z
    const bl = Math.hypot(bx, bz) || 1
    bx /= bl
    bz /= bl
    const dot = Math.max(0.55, bx * n1x + bz * n1z)
    const dist = offset / dot
    return [p[0] + bx * dist, p[1] + bz * dist]
  })
}

// Flat horizontal collar between innerPoly and outerPoly (top face).
function collarGeo(inner, outer, y, repeat = 8) {
  const pos = [],
    uv = [],
    idx = []
  const n = inner.length
  for (let i = 0; i < n; i++) {
    const [ix, iz] = inner[i]
    const [ox, oz] = outer[i]
    pos.push(ix, y, iz, ox, y, oz)
    uv.push(ix / repeat, iz / repeat, ox / repeat, oz / repeat)
    const a = i * 2,
      b = ((i + 1) % n) * 2
    idx.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// Work in the island's own frame. +u goes SE towards the climbing tower,
// +v faces the visitor at the jump stop. Only the mapped outlines are fixed.
// The broken red cliffs, recessed earth and back pool follow the photo series:
// https://commons.wikimedia.org/wiki/File:昆明动物园-猴山_2024-12-15_01.jpg
// https://www.cnr.cn/yn/yaowen/20240127/t20240127_526573889.shtml
const { cos, sin, min, max, abs } = Math
const { smoothstep } = T.MathUtils
const pond = { u: -0.4, v: -4.7, y: -0.7, rx: 3.65, rz: 2.04 }

// Short split faces, mostly along the exposed west cliff. The plan section
// follows each edge of the source polygon. Anchoring the toe slightly inside
// that edge keeps the dry moat open. The long faces lean back toward the rock.
function cliffFins(shape, ditchDepth) {
  const positions = [],
    colors = []
  let seed = 3849
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [i, [x, z]] of shape.entries()) {
    const [a, b] = shape[(i + 1) % shape.length]
    const len = Math.hypot(a - x, b - z),
      ux = (a - x) / len,
      uz = (b - z) / len
    const count = Math.ceil(len / 1.02)
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count
      const u = x + (a - x) * t,
        v = z + (b - z) * t
      // The hollow sections of the outcrop have open mouths below deck.
      if (
        v > 2 &&
        (Math.abs(u + 7.8) < 1.42 ||
          Math.abs(u + 0.4) < 1.25 ||
          Math.abs(u - 12.2) < 1.13)
      )
        continue
      const top =
        -1.25 + random() * 0.68 + (u < -4 && v < 3.9 ? random() * 1.42 : 0)
      const width = (len / count) * (0.39 + 0.15 * random()),
        thickness = 0.31 + random() * 0.31
      const lean = 0.17 + 0.32 * random(),
        tilt = (random() - 0.5) * 0.51,
        shade = 0.84 + 0.31 * random()
      const edges = Array.from({ length: 8 }, (_, k) => {
        const r = 0.85 + random() * 0.15,
          angle = k * Math.PI * 0.25 + 0.16 * random()
        return [width * Math.cos(angle) * r, thickness * Math.sin(angle) * r]
      })
      function slice(h, r) {
        return edges.map(([a, b]) => {
          const t = a * r + tilt * h,
            d = thickness + 0.06 + b * r + lean * h + 0.054 * random()
          const y =
            -ditchDepth -
            0.11 +
            h * (top + ditchDepth + 0.11) +
            (0.16 * random() - 0.08) * h
          const m = shade * (0.31 + 0.55 * h) * (0.75 + 0.25 * r)
          return [u + ux * t - uz * d, y, v + uz * t + ux * d, m]
        })
      }
      function triangle(...pts) {
        for (const [u, h, v, m] of pts) {
          positions.push(u, h, v)
          colors.push(m, m * 0.64, m * 0.67)
        }
      }
      let ring = slice(0, 0.88)
      for (const [h, r] of [
        [0.3, 1],
        [0.56, 0.95],
        [0.59, 0.88],
        [0.63, 1],
        [0.92, 0.91],
        [1, 0.69],
      ]) {
        const next = slice(h, r)
        for (let k = 0; k < 8; k++) {
          const l = (k + 1) % 8
          triangle(ring[k], next[k], ring[l])
          triangle(next[k], next[l], ring[l])
        }
        ring = next
      }
      for (let k = 1; k < 7; k++) triangle(ring[0], ring[k + 1], ring[k])
    }
  }
  return { positions, colors }
}

function grotto(root, material) {
  const { rockRel, summit, islandOffset, axisRad, ditchDepth } = MONKEY_INFO
  const shape = rockRel.map(([x, z]) => [
    x * cos(axisRad) + z * sin(axisRad),
    z * cos(axisRad) - x * sin(axisRad),
  ])
  // Plane intersections produce steep, split faces. A height field alone
  // would seal the recesses in the cliffs above the dry moat.
  const ridges = [
    [-15, -1, 2.4, 3.6, 0.85],
    [-12, 2.4, 2.9, 1.8, 0.54],
    [-9.3, -0.1, 3.8, 3.7, 1.15],
    [-5.3, 2.1, 2.4, 2.2, 1.32],
    [-4.3, -3.8, 1.25, 2.5, 0.52],
    [-2.8, 4.2, 1.4, 1.25, 1.28],
    [-2.55, 0.25, 1.5, 2.15, 0.44],
    [1.2, 2.55, 1.55, 1.65, 0.42],
    [4.8, -5.65, 2.55, 1.38, 0.4],
    [11, -4.9, 2.8, 1.8, 0.37],
    [13.7, 0.1, 2.15, 2.17, -0.05],
    [15.9, -2.6, 1.45, 1.75, 0.72],
    [-8.8, -7, 3.9, 1.45, 0.48],
    [-0.48, -8.64, 3.7, 1.2, 0.45],
  ]
  const size = 84
  const surface = new MarchingCubes(size, material, false, false, 100000)
  const field = surface.field
  surface.isolation = 0
  field.fill(-4)
  const width = 42,
    depth = 23,
    top = summit + 0.6,
    bottom = -ditchDepth - 0.36
  const span = top - bottom
  for (let k = 0; k < size; k++) {
    const v = (k / size - 0.5) * depth - 2
    for (let i = 0; i < size; i++) {
      const u = (i / size - 0.5) * width
      const sd = signedPolyDist(u, v, shape)
      if (sd > 0.7) continue
      let h = islandOffset
      for (const [x, z, rx, rz, elevation] of ridges) {
        const a = abs(u - x) / rx,
          b = abs(v - z) / rz
        const d = max(a, b, 0.74 * (a + b))
        const bulk = u < -3.5 ? 4.65 : 3.1
        h = max(h, elevation - max(0.27 * d, (d - 0.59) * bulk))
      }
      const grate = sin(u * 1.5 + 0.6 * v) + cos(v * 2.25 - 0.6 * u)
      const terrace = 1 - smoothstep(Math.hypot(u - 7.4, v), 3.6, 5.55)
      const poolDist = Math.hypot(
        (u - pond.u) / pond.rx,
        (v - pond.v) / pond.rz,
      )
      const hollow = 1 - smoothstep(poolDist, 0.82, 1.22)
      const grit = sin(3.55 * u + v) * cos(v * 4.9 - u * 0.81)
      const scars = abs(sin(1.92 * u - 0.48 * v + 0.12 * grate))
      h += 0.22 * grate + 0.18 * grit - 0.48 * max(0, 1 - 5 * scars)
      if (u < -3.5) {
        const fracture = abs(sin(3.65 * u - 0.98 * v + 0.29 * grate))
        const split = max(0, 1 - 3.4 * fracture)
        h = max(
          islandOffset - 0.13,
          h - 0.47 * split + 0.095 * sin(7.3 * v + u),
        )
      }
      h += terrace * (islandOffset + 0.035 * grate - h)
      h +=
        hollow * (pond.y - 0.24 + min(0.9, max(0, poolDist - 0.83) * 2.8) - h)
      const roughness = 1 - max(terrace, hollow)
      const nearEdge = 1 - smoothstep(-sd, 0.4, 2.4)
      // Three alcoves open laterally. Their mouths meet the cliff face.
      const entrance = min(
        Math.hypot((u + 7.8) / 1.22, (v - 4.9) / 2.6),
        Math.hypot((u + 0.4) / 1.05, (v - 6.1) / 2.95),
        Math.hypot((u - 12.2) / 0.98, (v - 4.45) / 2.1),
      )
      for (let j = 0; j < size; j++) {
        const y = bottom + (j / size) * span
        const seam = abs(sin(2.47 * u + 0.69 * v + y * 0.25 + 0.38 * grate))
        const band =
          0.08 * cos(y * 5.63 + grate) + 0.06 * sin(y * 8.1 + u * 0.79)
        const cracks = 0.11 * grit + band + 0.62 * max(0, 1 - seam * 4)
        const outward = -sd - 0.17 - 0.13 * grate - cracks * nearEdge
        const overhang = max(entrance, (abs(y + 2.52) - 0.25) / 0.83)
        const roof = h - y + 0.31 * roughness * band
        field[i + size * (j + size * k)] = min(
          outward,
          roof,
          summit - y,
          overhang - 1 + 0.14 * band,
        )
      }
    }
  }
  surface.update()
  const g = new T.BufferGeometry(),
    count = surface.count
  const p = surface.geometry.attributes.position.array
  const fins = cliffFins(shape, ditchDepth)
  const positions = new Float32Array(count * 3 + fins.positions.length)
  const colors = new Float32Array(positions.length)
  positions.set(fins.positions, count * 3)
  colors.set(fins.colors, count * 3)
  const cell = (n) => max(0, min(size - 1, Math.round((n + 1) * size * 0.5)))
  for (let i = 0; i < count; i++) {
    const at = i * 3,
      a = p[at],
      b = p[at + 1],
      c = p[at + 2]
    const u = (a * width) / 2,
      y = bottom + ((b + 1) * span) / 2,
      v = (c * depth) / 2 - 2
    positions.set([u, y, v], at)
    const x = cell(a),
      j = cell(b),
      z = cell(c)
    let covered = 0
    for (let d = 3; d <= 24; d += 3)
      if (j + d < size && field[x + size * (j + d + size * z)] > 0) covered++
    const darkVein = max(0, 1 - abs(sin(u * 3.25 + v * 1.46 + y * 0.37)) * 5)
    const mineral =
      0.085 * cos(u * 1.73 + v * 3.88) +
      0.084 * sin(y * 8.1 + u * 1.4 + v * 2.2)
    const split = abs(
      sin(
        2.47 * u +
          0.69 * v +
          y * 0.25 +
          0.38 * (sin(u * 1.5 + 0.6 * v) + cos(v * 2.25 - 0.6 * u)),
      ),
    )
    const cliff = 1 - smoothstep(y, -1.85, -0.36)
    const oxide =
      0.68 + 0.12 * smoothstep(y, -ditchDepth, 0.9) + mineral - 0.24 * darkVein
    const value =
      oxide *
      max(0.1, 1 - 0.16 * covered) *
      (1 - 0.31 * cliff) *
      (1 - 0.49 * max(0, 1 - 5 * split))
    const ochre =
      0.09 * sin(u * 0.81 + v * 0.87) + 0.04 * cos(4.7 * v + 0.57 * y)
    colors.set([value, (0.66 + ochre) * value, (0.69 + ochre) * value], at)
  }
  g.setAttribute('position', new T.BufferAttribute(positions, 3))
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  surface.geometry.dispose()
  return mesh(root, g, material)
}

// Angular chunks sit partially buried in the ledges. Reuse one instanced
// geometry to keep the weathered surface detail inexpensive at walking range.
function scree(root, ground, material) {
  const stone = new T.DodecahedronGeometry(1, 1)
  const p = stone.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const scale = 0.82 + 0.22 * cos(9 * x - 5 * y + 8 * z)
    p.setXYZ(i, scale * x, scale * y, scale * z)
  }
  stone.computeVertexNormals()
  const colorsByHeight = []
  for (let i = 0; i < p.count; i++) {
    const shade = 0.56 + 0.35 * smoothstep(p.getY(i), -0.9, 0.62)
    colorsByHeight.push(shade, shade, shade)
  }
  stone.setAttribute('color', new T.Float32BufferAttribute(colorsByHeight, 3))
  const rubble = new T.InstancedMesh(stone, material, 330)
  const piece = new T.Object3D()
  let seed = 579
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const colors = [0xf3d6cb, 0xe5c7c9, 0xffdfce, 0xb8aaa6, 0xeac7bd]
  const stoneAt = (x, y, z, w, h, d) => {
    piece.position.set(x, y - 0.16 * h, z)
    piece.rotation.set(
      0.45 * random(),
      random() * Math.PI,
      -0.35 + 0.7 * random(),
    )
    piece.scale.set(w, h, d)
    piece.updateMatrix()
    rubble.setColorAt(
      rubble.count,
      new T.Color(colors[Math.floor(random() * colors.length)]),
    )
    rubble.setMatrixAt(rubble.count++, piece.matrix)
  }
  rubble.count = 0
  // A scatter of small scree deposits concentrated where the cliff foot
  // meets the dry ditch. Keep the broad central apron open.
  const { rockRel, axisRad, ditchDepth } = MONKEY_INFO
  rockRel.forEach(([x, z], i) => {
    const [xx, zz] = rockRel[(i + 1) % rockRel.length]
    for (let t = 0; t < 1; t += 0.13) {
      const X = x + t * (xx - x),
        Z = z + t * (zz - z)
      const r = 0.027 + random() ** 3 * 0.162
      stoneAt(
        (X * cos(axisRad) + Z * sin(axisRad)) * 1.045,
        -ditchDepth + 0.025,
        (Z * cos(axisRad) - X * sin(axisRad)) * 1.045,
        r,
        r * 0.77,
        r * 0.89,
      )
    }
  })
  for (let i = 0; i < 170; i++) {
    const x = random() * 29 - 14.5,
      z = random() * 11 - 6
    if (
      Math.hypot(x - 7.4, z) < 3.5 ||
      Math.hypot((x - pond.u) / pond.rx, (z - pond.v) / pond.rz) < 1.25
    )
      continue
    const hit = ground(x, z)
    if (!hit || hit.face.normal.y < 0.52) continue
    const r = 0.065 + random() ** 2 * 0.6
    stoneAt(x, hit.point.y, z, r, r * (0.7 + random()), r * 0.85)
  }
  rubble.castShadow = rubble.receiveShadow = true
  root.add(rubble)
  return rubble
}

function retainingConcrete() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const c = canvas.getContext('2d')
  let s = 328
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  c.fillStyle = '#a49e93'
  c.fillRect(0, 0, 512, 256)
  // Long water runnels under the concrete cap with darker damp patches.
  for (let i = 0; i < 60; i++) {
    const x = 512 * r(),
      depth = 24 + 190 * r() ** 3
    const shade = c.createLinearGradient(0, 0, 0, depth)
    shade.addColorStop(0, '#1e211c77')
    shade.addColorStop(1, '#2f302900')
    c.fillStyle = shade
    for (let j = 0; j < 12; j++)
      c.fillRect(x + r() * 28, 0, 1 + r() * 5, depth * (0.64 + 0.5 * r()))
  }
  for (let i = 0; i < 880; i++) {
    c.fillStyle = r() < 0.32 ? '#eee4bf0f' : '#392d2714'
    c.fillRect(r() * 512, 0, r() * 5, 6 + r() ** 2 * 232)
  }
  for (let y = 14; y < 255; y += 85) {
    c.fillStyle = '#38372f58'
    c.fillRect(0, y, 512, 1)
    c.fillStyle = '#eee6dc8a'
    c.fillRect(0, y + 1, 512, 1)
  }
  const grime = c.createLinearGradient(0, 170, 0, 256)
  grime.addColorStop(0, '#66351c00')
  grime.addColorStop(1, '#522709a6')
  c.fillStyle = grime
  c.fillRect(0, 170, 512, 86)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.RepeatWrapping
  return concreteSurface(map)
}

export function monkeyStudy(scene, _s, macaque) {
  const { wallRel, ditchDepth, deckOffset, axisRad } = MONKEY_INFO
  const root = new T.Group()
  root.name = 'Monkey Hill (OSM way/1137593421 & way/1254790749)'
  root.position.set(cx, LEVELS.monkeyDeck, cz)
  scene.add(root)
  const sand = grain('sand')
  sand.repeat.set(2, 2)
  const surf = (color) =>
    new T.MeshStandardMaterial({
      map: sand,
      bumpMap: sand,
      bumpScale: 0.026,
      color,
      roughness: 0.92,
      side: T.DoubleSide,
    })
  const concrete = retainingConcrete(),
    paving = surf(0xdbebf9)
  const outerRim = offsetPoly(wallRel, 3.8)
  const curbOuter = offsetPoly(wallRel, 0.42)
  mesh(root, collarGeo(wallRel, outerRim, deckOffset, 9), paving)
  mesh(
    root,
    wallRibbon(curbOuter, deckOffset, deckOffset + 0.24, 6, true),
    paving,
  )
  mesh(
    root,
    wallRibbon(wallRel, deckOffset, deckOffset + 0.24, 6, false),
    paving,
  )
  mesh(root, collarGeo(wallRel, curbOuter, deckOffset + 0.24, 6), paving)
  const wall = wallRibbon(wallRel, -ditchDepth, deckOffset, 7)
  const tex = wall.attributes.uv
  for (let i = 1; i < tex.count; i += 2) tex.setY(i, 1)
  mesh(root, wall, concrete)
  mesh(root, flatPolyGeo(wallRel, -ditchDepth, 8), surf(0x875541))
  buildSafetyRail(root, wallRel, offsetPoly, deckOffset)

  // Build and raycast in local island coordinates; rotate the assembled group
  // onto the georeferenced long axis only once everything has been grounded.
  const island = new T.Group()
  const rock = rockSurface()
  const hill = grotto(island, rock)
  const ray = new T.Raycaster(new V(), new V(0, -1, 0))
  function ground(u, v) {
    ray.ray.origin.set(u, 10, v)
    return ray.intersectObject(hill, false)[0]
  }
  const { towerSeat, ripples } = buildClimbingFrames(island, ground, pond, rock)
  const rubble = scree(island, ground, rock)
  const animals = [
    [-12.7, 3.35, 0.65],
    [-9.8, 2.26, -0.24],
    [-7.45, 3.95, 0.26],
    [-5.1, 2.15, 0.59],
    [-3.7, 3.73, -0.84],
    [-2.8, 4.35, -0.1],
    [-0.65, 3.53, 0.77],
    [0.17, 3.4, -0.73],
    [1.43, 2.48, -0.46],
    [3.85, 1.17, 0.8],
    [5.52, -0.8, -0.91],
    [8.74, 1.3, 0.32],
    [11.7, 1.69, -0.33],
    [towerSeat.x, towerSeat.z, -0.21],
  ]
  const skin = new T.MeshStandardMaterial({
    color: 0x9c8264,
    roughness: 0.95,
    map: hide(true),
  })
  const shadowGeo = new T.CircleGeometry(0.175, 18)
  const shadowMat = new T.MeshBasicMaterial({
    color: 0x20160f,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  })
  const updates = []
  animals.forEach(([u, v, yaw], i) => {
    const onTower = i === animals.length - 1
    const g = new T.Group()
    let normal = new V(0, 1, 0)
    if (onTower) {
      g.position.copy(towerSeat)
    } else {
      // Select a level perch close to the intended position. The surface
      // sample includes the instanced fragments that rise above the cliff.
      let best = Infinity
      for (let n = 0; n < 9; n++) {
        const r = Math.sqrt(n) * 0.235
        const x = u + r * cos(n * 2.4),
          z = v + r * sin(n * 2.4)
        const hit = ground(x, z)
        if (!hit) continue
        const cost = 1 - hit.face.normal.y + r * 0.27
        if (cost < best) {
          normal = hit.face.normal
          best = cost
          g.position.copy(hit.point)
        }
        if (best < 0.1) break
      }
      ray.ray.origin.set(g.position.x, 10, g.position.z)
      const fragment = ray.intersectObject(rubble, false)[0]
      if (fragment && fragment.point.y > g.position.y) {
        g.position.copy(fragment.point)
        const mat = new T.Matrix4()
        rubble.getMatrixAt(fragment.instanceId, mat)
        normal = fragment.face.normal
          .clone()
          .applyNormalMatrix(new T.Matrix3().getNormalMatrix(mat))
      }
      const shadow = mesh(island, shadowGeo, shadowMat, ...g.position)
      shadow.position.y += 0.008
      shadow.visible = normal.y > 0.79
      shadow.quaternion.setFromUnitVectors(new V(0, 0, 1), normal)
      shadow.castShadow = false
    }
    g.position.y -= 0.018
    g.rotation.y = yaw
    if (i === 2 || i === 7 || i === 11) g.scale.setScalar(0.72)
    const order = [8, 3, 13, 5].indexOf(i)
    if (order >= 0)
      g.userData.subject = { stop: 'monkey', center: 0.32, zoom: 10, order }
    island.add(g)
    const animate = macaque(g, skin)
    updates.push((t) => animate(t + 1.7 * i))
  })
  island.rotation.y = -axisRad
  root.add(island)
  return (t) => {
    ripples.value = t
    updates.forEach((fn) => fn(t))
  }
}
