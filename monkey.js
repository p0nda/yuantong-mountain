import * as T from 'three'
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js'
import { grain, hide } from './materials.js'
import { MONKEY_HILL } from './park-data.js'
import { LEVELS, pip, signedPolyDist } from './park.js'

// 1:1 OpenStreetMap double contours for Kunming Zoo Monkey Hill:
// - Outer retaining wall: way/1137593421 (44.8 x 24.9 m, 833 m2)
// - Inner rock mass:      way/1254790749 (37.6 x 17.9 m, 485 m2)
// - Measured moat width:  3.2 - 3.8 m (median 3.6 m)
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
  summit: 3.9, // above viewing deck (~7.3 m above moat floor)
  deckOffset: 0.06,
  islandOffset: -0.25, // slight recessed rim around rock base above moat wall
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

// Limestone karst grotto conforming 1:1 to OSM way/1254790749 (37.6 x 17.9 m curved island).
function grotto(root, sand) {
  const { rockRel, summit, islandOffset, axisRad } = MONKEY_INFO
  const material = new T.MeshStandardMaterial({
    map: sand,
    bumpMap: sand,
    bumpScale: 0.085,
    vertexColors: true,
    roughness: 0.94,
  })
  const xs = rockRel.map((p) => p[0])
  const zs = rockRel.map((p) => p[1])
  const minX = Math.min(...xs) - 1.2,
    maxX = Math.max(...xs) + 1.2
  const minZ = Math.min(...zs) - 1.2,
    maxZ = Math.max(...zs) + 1.2
  const cX = (minX + maxX) * 0.5,
    cZ = (minZ + maxZ) * 0.5
  const halfX = (maxX - minX) * 0.5,
    halfZ = (maxZ - minZ) * 0.5
  const y0 = -1.6
  const yTop = summit + 0.9
  const spanY = yTop - y0

  // Oriented crag peaks along the elongated major axis (~38 deg)
  const ux = Math.cos(axisRad),
    uz = Math.sin(axisRad)
  const vx = -uz,
    vz = ux
  const peaks = [
    [-11.2, -0.6, 5.4, 4.6, 3.1],
    [-4.5, 1.0, 6.2, 5.2, summit + 0.35],
    [2.6, -0.9, 5.8, 4.9, 3.55],
    [9.2, 0.8, 5.5, 4.6, 2.95],
    [13.4, -0.4, 3.8, 3.5, 2.05],
  ]

  // Shallow recessed rock alcoves on the front/rear faces ("洞穴较多")
  // rather than punching rectangular holes straight through the ridge spine.
  const caves = [
    [-6.2, 3.8, 1.55, 1.35],
    [5.8, 3.6, 1.65, 1.3],
    [0.0, -3.9, 1.5, 1.25],
    [9.4, -2.8, 1.35, 1.15],
  ]

  const size = 58
  const surface = new MarchingCubes(size, material, false, false, 64000)
  const field = surface.field
  surface.isolation = 0

  for (let k = 0; k < size; k++) {
    const z = cZ + ((2 * k) / size - 1) * halfZ
    for (let i = 0; i < size; i++) {
      const x = cX + ((2 * i) / size - 1) * halfX
      const sd = signedPolyDist(x, z, rockRel)
      if (sd > 1.2) {
        for (let j = 0; j < size; j++) field[i + size * (j + size * k)] = -4
        continue
      }
      const u = x * ux + z * uz
      const v = x * vx + z * vz
      let crown = islandOffset + 0.45
      for (const [pu, pv, ru, rv, h] of peaks) {
        const a = (u - pu) / ru
        const b = (v - pv) / rv
        const dome = h * (1 - a * a * 0.78 - b * b * 0.88)
        if (dome > crown) crown = dome
      }
      const edgeScale = Math.min(1, Math.max(0, -sd / 2.2))
      crown = islandOffset + (crown - islandOffset) * (0.28 + 0.72 * edgeScale)
      const seam =
        0.16 * Math.sin(x * 1.15 + z * 0.85) +
        0.22 * Math.cos(x * 0.68 - z * 1.05) +
        0.12 * Math.sin(u * 0.55) * Math.cos(v * 0.9)
      for (let j = 0; j < size; j++) {
        const y = y0 + (j * spanY) / size
        const fracture =
          0.16 * Math.sin(3.8 * y + seam * 4.5) +
          0.14 * Math.cos(z * 2.6 + x * 0.75 * y) +
          0.11 * Math.sin(x * 2.9 - z * 0.65 + y)
        let carved = Math.min(
          crown + seam + 0.3 * fracture - y,
          -sd - 0.12 + 0.2 * fracture,
          y - (islandOffset - 1.1),
        )
        for (const [cu, cv, rH, rY] of caves) {
          const du = (u - cu) / rH
          const dv = (v - cv) / 2.6
          const dy = (y - (islandOffset + 0.7)) / rY
          const cavity = du * du + dv * dv + dy * dy - 1 + 0.15 * fracture
          if (cavity < carved) carved = cavity
        }
        field[i + size * (j + size * k)] = carved
      }
    }
  }
  surface.update()
  const geo = new T.BufferGeometry()
  const p = surface.geometry.attributes.position.array
  const verts = [],
    uv = [],
    colors = []
  for (let i = 0; i < surface.count * 3; i += 3) {
    const x = cX + p[i] * halfX
    const y = y0 + ((p[i + 1] + 1) * spanY) / 2
    const z = cZ + p[i + 2] * halfZ
    verts.push(x, y, z)
    uv.push(x * 0.075 + z * 0.055, y * 0.14 - z * 0.025)
    const ia = Math.max(0, Math.min(size - 1, Math.floor(((p[i] + 1) * size) / 2)))
    const ib = Math.max(0, Math.min(size - 1, Math.floor(((p[i + 1] + 1) * size) / 2)))
    const ic = Math.max(0, Math.min(size - 1, Math.floor(((p[i + 2] + 1) * size) / 2)))
    let blocked = 0
    for (let q = 3; q <= 18; q += 3)
      if (ib + q < size && field[ia + size * (ib + q + size * ic)] > 0) blocked++
    const vein =
      0.08 * Math.sin(z * 2.5 + 1.4 * x) +
      0.1 * Math.cos(x * 3.8 + y * 1.4) +
      0.06 * Math.sin(y * 16 + x)
    const strata = 0.075 * Math.sin(y * 7.8 + 0.45 * x) + 0.035 * Math.cos(y * 14.5 - z * 0.5)
    const value =
      (0.70 + 0.17 * Math.max(0, y / summit) + vein + strata) *
      Math.max(0.14, 1 - blocked * 0.18)
    const moss = Math.max(0, -z * 0.03 + 0.18) * Math.max(0, 1 - y / 2.2) * 0.14
    colors.push(value * (0.90 - moss * 0.35), value * (0.93 + moss * 0.25), value * (0.99 - moss * 0.45))
  }
  for (const [k, a, n] of [
    ['position', verts, 3],
    ['uv', uv, 2],
    ['color', colors, 3],
  ])
    geo.setAttribute(k, new T.Float32BufferAttribute(a, n))
  geo.computeVertexNormals()
  surface.geometry.dispose()
  return mesh(root, geo, material)
}

export function monkeyStudy(scene, _s, macaque) {
  const { wallRel, rockRel, ditchDepth, deckOffset, islandOffset, railHeight, axisRad, summit } =
    MONKEY_INFO
  const root = new T.Group()
  root.name = 'Monkey Hill (OSM way/1137593421 & way/1254790749)'
  root.position.set(cx, LEVELS.monkeyDeck, cz)
  scene.add(root)

  const sand = grain('sand')
  sand.repeat.set(2, 2)
  const surf = (color, rough = 0.92) =>
    new T.MeshStandardMaterial({
      map: sand,
      bumpMap: sand,
      bumpScale: 0.025,
      color,
      roughness: rough,
      side: T.DoubleSide,
    })

  const concrete = surf(0xcfd3cf, 0.9)
  const innerRockMat = surf(0xa4a199, 0.95)
  const paving = surf(0xd9dcd7, 0.88)
  const moatMat = surf(0x6c6559, 0.72)
  const iron = new T.MeshStandardMaterial({
    color: 0x2f3b38,
    metalness: 0.48,
    roughness: 0.56,
  })
  const wood = new T.MeshStandardMaterial({
    color: 0x7c5b3e,
    roughness: 0.94,
  })

  const deckY = deckOffset
  const moatY = -ditchDepth
  const islandY = islandOffset

  // Outer viewing promenade collar around real retaining wall (3.8 m wide)
  const outerRim = offsetPoly(wallRel, 3.8)
  const curbOuter = offsetPoly(wallRel, 0.42)
  mesh(root, collarGeo(wallRel, outerRim, deckY, 9), paving)
  // Low concrete safety curb right on the wall edge
  mesh(root, wallRibbon(curbOuter, deckY, deckY + 0.24, 6, true), concrete)
  mesh(root, wallRibbon(wallRel, deckY, deckY + 0.24, 6, false), concrete)
  mesh(root, collarGeo(wallRel, curbOuter, deckY + 0.24, 6), concrete)

  // Vertical outer retaining wall dropping 3.4 m down to moat floor
  mesh(root, wallRibbon(wallRel, moatY, deckY, 7, false), concrete)
  // Moat floor matching exact outer wall polygon
  mesh(root, flatPolyGeo(wallRel, moatY, 8), moatMat)
  // Subtle damp shallow water ring inside moat bottom
  const waterMat = new T.MeshStandardMaterial({
    color: 0x4f645e,
    roughness: 0.16,
    metalness: 0.15,
    transparent: true,
    opacity: 0.62,
  })
  const waterRing = mesh(root, flatPolyGeo(wallRel, moatY + 0.12, 10), waterMat)
  waterRing.castShadow = false

  // Inner karst island retaining base & top apron
  mesh(root, wallRibbon(rockRel, moatY, islandY, 7, true), innerRockMat)
  mesh(root, flatPolyGeo(rockRel, islandY, 9), surf(0xbcb29b, 0.94))

  // Iron perimeter railing following exact 20-vertex curved retaining wall
  const railPoly = offsetPoly(wallRel, 0.21)
  const postMatrices = []
  const railSegs = []
  const dummy = new T.Object3D()
  const up = new V(0, 1, 0)
  for (let i = 0; i < railPoly.length; i++) {
    const [ax, az] = railPoly[i]
    const [bx, bz] = railPoly[(i + 1) % railPoly.length]
    const len = Math.hypot(bx - ax, bz - az)
    const steps = Math.max(1, Math.round(len / 1.85))
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const px = ax + (bx - ax) * t
      const pz = az + (bz - az) * t
      dummy.position.set(px, deckY + railHeight * 0.5, pz)
      dummy.quaternion.identity()
      dummy.scale.set(1, 1, 1)
      dummy.updateMatrix()
      postMatrices.push(dummy.matrix.clone())
    }
    for (const h of [railHeight, 0.54]) {
      const A = new V(ax, deckY + h, az)
      const B = new V(bx, deckY + h, bz)
      const mid = A.clone().lerp(B, 0.5)
      dummy.position.copy(mid)
      dummy.quaternion.setFromUnitVectors(up, B.clone().sub(A).normalize())
      dummy.scale.set(1, A.distanceTo(B) + 0.04, 1)
      dummy.updateMatrix()
      railSegs.push(dummy.matrix.clone())
    }
  }
  const posts = new T.InstancedMesh(
    new T.CylinderGeometry(0.045, 0.056, railHeight, 8),
    iron,
    postMatrices.length,
  )
  postMatrices.forEach((m, i) => posts.setMatrixAt(i, m))
  posts.castShadow = true
  root.add(posts)

  const rails = new T.InstancedMesh(
    new T.CylinderGeometry(0.036, 0.036, 1, 8),
    iron,
    railSegs.length,
  )
  railSegs.forEach((m, i) => rails.setMatrixAt(i, m))
  rails.castShadow = true
  root.add(rails)

  // Sculpted elongated karst grotto rock island
  const hill = grotto(root, sand)

  // Rustic A-frame wooden climbing structures on the karst island (Kunming Zoo enrichment)
  const ux = Math.cos(axisRad),
    uz = Math.sin(axisRad)
  const vx = -uz,
    vz = ux
  const frameDefs = [
    [-7.5, -2.5],
    [1.8, 3.0],
    [8.2, -1.8],
  ]
  for (const [fu, fv] of frameDefs) {
    const px = fu * ux + fv * vx
    const pz = fu * uz + fv * vz
    for (const s of [-1, 1]) {
      const leg = mesh(root, new T.CylinderGeometry(0.08, 0.11, 3.4, 8), wood, px + s * 0.52 * vx, islandY + 1.55, pz + s * 0.52 * vz)
      leg.rotation.x = s * 0.24 * Math.cos(axisRad)
      leg.rotation.z = -s * 0.24 * Math.sin(axisRad)
    }
    const bar = mesh(root, new T.CylinderGeometry(0.075, 0.085, 2.8, 8), wood, px, islandY + 2.65, pz)
    bar.rotation.z = Math.PI * 0.5
    bar.rotation.y = -axisRad
  }

  // Place 14 animated rhesus macaques on actual raycasted karst rock ledges!
  root.updateMatrixWorld(true)
  const ray = new T.Raycaster()
  const source = new V()
  const skin = new T.MeshStandardMaterial({
    color: 0xa78b61,
    roughness: 0.95,
    map: hide(true),
  })
  const monkeyLocalPoses = [
    [-11.0, 0.5, 0.6],
    [-8.4, -1.2, 1.3],
    [-6.0, 2.2, -0.4],
    [-3.8, 0.4, 0.2],
    [-2.1, -1.6, -1.1],
    [-0.5, 3.1, 0.7],
    [1.6, 1.2, -0.3],
    [3.5, -1.4, 1.0],
    [5.6, 2.0, -0.8],
    [7.8, 0.3, 0.5],
    [10.2, -0.8, -1.4],
    [12.0, 1.4, 0.9],
    [-4.8, 3.8, 0.1],
    [4.4, -3.5, 2.1],
  ]
  const updates = []
  monkeyLocalPoses.forEach(([mu, mv, yaw], i) => {
    const x = mu * ux + mv * vx
    const z = mu * uz + mv * vz
    source.set(root.position.x + x, root.position.y + summit + 4, root.position.z + z)
    ray.set(source, new V(0, -1, 0))
    const hit = ray.intersectObject(hill, false)[0]
    const y = hit ? hit.point.y - root.position.y : islandY
    const g = new T.Group()
    g.position.set(x, y - 0.018, z)
    g.rotation.y = yaw
    // A couple of juveniles for realism
    if (i === 2 || i === 8 || i === 12) g.scale.setScalar(0.72)
    root.add(g)
    const animate = macaque(g, skin)
    updates.push((t) => animate(t + 1.7 * i))
    const shadow = mesh(
      root,
      new T.CircleGeometry(0.3, 14),
      new T.MeshBasicMaterial({ color: 0x1a1510, transparent: true, opacity: 0.36 }),
      x,
      y + 0.012,
      z,
    )
    shadow.quaternion.setFromUnitVectors(
      new V(0, 0, 1),
      hit?.face?.normal ?? new V(0, 1, 0),
    )
    shadow.castShadow = false
  })

  return (t) => updates.forEach((fn) => fn(t))
}
