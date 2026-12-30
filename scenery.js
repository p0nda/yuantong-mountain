import { buildCity } from './city.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { groundMaterial, pathMaterial } from './surfaces.js'
import { grain, sky, flagstoneTex } from './materials.js'
import { forest } from './forest.js'
import { buildArchitecture } from './architecture.js'
import { borderPlanting, bench, benchSite, isBench } from './garden.js'
import { stops, height, pip, polyEdgeDist } from './park.js'
import {
  ZOO_BOUNDARY,
  MONKEY_HILL,
  PATHS,
  ENCLOSURES,
  WATER,
  CLIFFS,
  FOREST_ZONE,
  MONUMENTS,
  RIDES,
  BUILDINGS,
} from './park-data.js'
import { isInsideMonkeyWall } from './monkey.js'
import { buildAllHabitats } from './wildlife.js'

const V = T.Vector3

// World terrain bounds matching dem-data.js interior (1160 x 800 m around Kunming Zoo).
const X_MIN = -580,
  X_MAX = 580,
  Z_MIN = -400,
  Z_MAX = 400
const GRID_NX = 220,
  GRID_NZ = 156

// Fast 256 x 256 spatial clearance grid so trees/lamps/hedges never block roads or exhibits.
function buildClearanceGrid() {
  const N = 256
  const blocked = new Uint8Array(N * N)
  const toIx = (x) =>
    Math.max(
      0,
      Math.min(N - 1, Math.floor(((x - X_MIN) / (X_MAX - X_MIN)) * N)),
    )
  const toIz = (z) =>
    Math.max(
      0,
      Math.min(N - 1, Math.floor(((z - Z_MIN) / (Z_MAX - Z_MIN)) * N)),
    )
  const cellX = (i) => X_MIN + ((i + 0.5) / N) * (X_MAX - X_MIN)
  const cellZ = (j) => Z_MIN + ((j + 0.5) / N) * (Z_MAX - Z_MIN)

  function markDisc(cx, cz, r) {
    const i0 = toIx(cx - r),
      i1 = toIx(cx + r)
    const j0 = toIz(cz - r),
      j1 = toIz(cz + r)
    const r2 = r * r
    for (let j = j0; j <= j1; j++) {
      const z = cellZ(j)
      for (let i = i0; i <= i1; i++) {
        const x = cellX(i)
        if ((x - cx) ** 2 + (z - cz) ** 2 <= r2) blocked[j * N + i] = 1
      }
    }
  }

  function markSeg(ax, az, bx, bz, r) {
    const minX = Math.min(ax, bx) - r,
      maxX = Math.max(ax, bx) + r
    const minZ = Math.min(az, bz) - r,
      maxZ = Math.max(az, bz) + r
    const i0 = toIx(minX),
      i1 = toIx(maxX)
    const j0 = toIz(minZ),
      j1 = toIz(maxZ)
    const dx = bx - ax,
      dz = bz - az
    const l2 = dx * dx + dz * dz + 1e-12
    const r2 = r * r
    for (let j = j0; j <= j1; j++) {
      const z = cellZ(j)
      for (let i = i0; i <= i1; i++) {
        const x = cellX(i)
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2))
        if ((x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 <= r2)
          blocked[j * N + i] = 1
      }
    }
  }

  function markPoly(poly, margin = 0) {
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity
    for (const [x, z] of poly) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
    }
    const i0 = toIx(minX - margin),
      i1 = toIx(maxX + margin)
    const j0 = toIz(minZ - margin),
      j1 = toIz(maxZ + margin)
    for (let j = j0; j <= j1; j++) {
      const z = cellZ(j)
      for (let i = i0; i <= i1; i++) {
        const x = cellX(i)
        if (
          pip(x, z, poly) ||
          (margin > 0 && polyEdgeDist(x, z, poly) < margin)
        )
          blocked[j * N + i] = 1
      }
    }
  }

  // 1. All 103 real OSM walkways (width/2 + 2.0m margin)
  for (const p of PATHS) {
    const r = p.width * 0.5 + 2.0
    for (let i = 0; i < p.pts.length - 1; i++)
      markSeg(...p.pts[i], ...p.pts[i + 1], r)
  }
  // 2. Monkey Hill outer retaining wall + viewing promenade collar
  markPoly(MONKEY_HILL.wall, 5.0)
  // 3. Waterfowl Pond + bank margin
  markPoly(WATER.pond.pts, 3.0)
  // 4. Animal enclosures (keep animal yards & aviary interior free of random forest trees)
  for (const enc of [
    ENCLOSURES.elephant_main,
    ENCLOSURES.elephant_west,
    ENCLOSURES.rhino,
    ENCLOSURES.giraffe,
    ENCLOSURES.panda,
    ENCLOSURES.aviary,
    ENCLOSURES.reptile,
    ...ENCLOSURES.carnivore,
  ])
    markPoly(enc.pts, 1.4)
  // 5. All 29 context buildings + Ming city wall + Dianxi plaza
  for (const b of BUILDINGS) markPoly(b.pts, 1.5)
  markPoly(MONUMENTS.city_wall.pts, 2.0)
  markPoly(MONUMENTS.dianxi_plaza.pts, 1.5)
  // 6. Monuments, pavilions, gates
  markDisc(...MONUMENTS.tomb.center, 15)
  markDisc(...MONUMENTS.dianxi.center, 10)
  markDisc(...MONUMENTS.burmese.pos, 6)
  for (const pf of MONUMENTS.paifangs) markDisc(...pf.pos, 7.5)
  for (const pv of MONUMENTS.pavilions)
    markDisc(...pv.center, pv.size * 0.65 + 2.5)
  markDisc(...MONUMENTS.gates.east_entry.center, 15)
  markDisc(...MONUMENTS.gates.north.pos, 10.5)
  // 7. Amusement Park ride pads
  markDisc(...RIDES.ferris.pos, 26)
  markDisc(...RIDES.swing.pos, 14)
  for (const c of RIDES.carousels) markDisc(...c.pos, 9)
  // 8. Sightline corridors from stop viewpoints to targets
  for (const s of stops) {
    if (s.id === 'sakura') continue
    markSeg(
      s.x,
      s.z,
      s.look[0],
      s.look[1],
      ['east', 'wheel', 'hill'].includes(s.id) ? 8.0 : 4.6,
    )
  }

  return (x, z) => {
    if (x < X_MIN || x > X_MAX || z < Z_MIN || z > Z_MAX) return true
    return blocked[toIz(z) * N + toIx(x)] === 1
  }
}

// Build continuous ribbon geometry draped along a polyline of [x, z] points.
function ribbonGeo(pts, width, yOffset, uvAlong = 4, uvAcross = 5.1) {
  const half = width * 0.5
  const pos = [],
    uv = [],
    idx = []
  let dist = 0
  // Subdivide segments longer than 3.5 m so ribbon hugs DEM slopes cleanly
  const dense = [pts[0]]
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i],
      [bx, bz] = pts[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    const steps = Math.max(1, Math.ceil(len / 3.5))
    for (let s = 1; s <= steps; s++) {
      const t = s / steps
      dense.push([ax + (bx - ax) * t, az + (bz - az) * t])
    }
  }
  const n = dense.length
  for (let i = 0; i < n; i++) {
    const prev = dense[Math.max(0, i - 1)]
    const next = dense[Math.min(n - 1, i + 1)]
    let tx = next[0] - prev[0],
      tz = next[1] - prev[1]
    const tl = Math.hypot(tx, tz) || 1
    tx /= tl
    tz /= tl
    const nx = -tz,
      nz = tx
    if (i > 0)
      dist += Math.hypot(
        dense[i][0] - dense[i - 1][0],
        dense[i][1] - dense[i - 1][1],
      )
    const [cx, cz] = dense[i]
    for (const side of [-1, 1]) {
      const px = cx + nx * half * side
      const pz = cz + nz * half * side
      pos.push(px, height(px, pz) + yOffset, pz)
      uv.push(
        (side === 1 ? width / uvAcross : 0) + 0.5 - width / (2 * uvAcross),
        dist / uvAlong,
      )
    }
    if (i < n - 1) {
      const k = i * 2
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// Build real 3D stepped granite stairs & iron handrails for all 18 OSM staircases.
function buildStepsMeshes(scene) {
  const stepGeos = []
  const railGeos = []
  const up = new V(0, 1, 0)
  for (const p of PATHS) {
    if (p.kind !== 'steps') continue
    const w = p.width || 3.2
    const half = w * 0.5
    for (let i = 0; i < p.pts.length - 1; i++) {
      const [ax, az] = p.pts[i],
        [bx, bz] = p.pts[i + 1]
      const dx = bx - ax,
        dz = bz - az
      const segLen = Math.hypot(dx, dz)
      if (segLen < 0.4) continue
      const yaw = Math.atan2(dx, dz)
      const nx = -dz / segLen,
        nz = dx / segLen
      const count = Math.max(2, Math.round(segLen / 0.65))
      const treadD = segLen / count
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count
        const x = ax + dx * t,
          z = az + dz * t
        const y = height(x, z) + 0.1
        const box = new T.BoxGeometry(w, 0.34, treadD + 0.08)
        box.rotateY(yaw)
        box.translate(x, y - 0.1, z)
        stepGeos.push(box)
      }
      // Side iron handrails
      for (const side of [-1, 1]) {
        const A = new V(
          ax + nx * half * side,
          height(ax + nx * half * side, az + nz * half * side) + 0.92,
          az + nz * half * side,
        )
        const B = new V(
          bx + nx * half * side,
          height(bx + nx * half * side, bz + nz * half * side) + 0.92,
          bz + nz * half * side,
        )
        const dir = B.clone().sub(A)
        const rl = new T.CylinderGeometry(0.04, 0.04, dir.length() + 0.05, 6)
        rl.applyQuaternion(
          new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
        )
        const mid = A.clone().lerp(B, 0.5)
        rl.translate(mid.x, mid.y, mid.z)
        railGeos.push(rl)
        const posts = Math.max(2, Math.ceil(segLen / 3.5))
        for (let k = 0; k <= posts; k++) {
          const t = k / posts
          const px = A.x + (B.x - A.x) * t
          const pz = A.z + (B.z - A.z) * t
          const py = A.y + (B.y - A.y) * t
          const pg = new T.CylinderGeometry(0.04, 0.045, 0.95, 6)
          pg.translate(px, py - 0.48, pz)
          railGeos.push(pg)
        }
      }
    }
  }
  if (stepGeos.length) {
    const m = new T.Mesh(
      mergeGeometries(stepGeos),
      new T.MeshStandardMaterial({ color: 0xb7b3a8, roughness: 0.88 }),
    )
    m.receiveShadow = m.castShadow = true
    scene.add(m)
    stepGeos.forEach((g) => g.dispose())
  }
  if (railGeos.length) {
    const rm = new T.Mesh(
      mergeGeometries(railGeos),
      new T.MeshStandardMaterial({
        color: 0x313e3b,
        metalness: 0.5,
        roughness: 0.5,
      }),
    )
    rm.castShadow = true
    scene.add(rm)
    railGeos.forEach((g) => g.dispose())
  }
}

// Check whether a point lies inside the iconic "圆通樱潮" cherry blossom corridor.
function isBlossomZone(x, z) {
  // Core 200 x 100 m avenue + memorials/stone archways + North Gate twin stairs + East Gate entry
  if (x > 5 && x < 265 && z > -168 && z < 98) return true
  if (x > 335 && x < 448 && z > 180 && z < 248) return true
  return false
}

export function build(scene, route) {
  const groups = new Map(),
    tiles = [],
    animations = []
  let seed = 884
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const shapes = {
    box: new T.BoxGeometry(),
    pole: new T.CylinderGeometry(0.8, 1, 1, 10),
    roof: new T.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4),
    hedge: new T.PlaneGeometry(1, 1),
  }
  const material = new T.MeshStandardMaterial({ roughness: 0.86 })
  function add(shape, color, x, y, z, w, h, d, angle = 0) {
    const q = angle?.isQuaternion
      ? angle
      : new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), angle)
    const m = new T.Matrix4().compose(new V(x, y, z), q, new V(w, h, d))
    const key = shape + ':' + Math.floor(x / 100) + ':' + Math.floor(z / 100)
    if (!groups.has(key)) groups.set(key, { shape, items: [] })
    groups.get(key).items.push([m, new T.Color(color)])
  }

  // 1. Real DEM Terrain Mesh (1160 x 800 m, excavating Monkey Hill moat way/1137593421)
  const ground = new T.PlaneGeometry(
    X_MAX - X_MIN,
    Z_MAX - Z_MIN,
    GRID_NX,
    GRID_NZ,
  ).rotateX(-Math.PI / 2)
  ground.translate((X_MIN + X_MAX) * 0.5, 0, (Z_MIN + Z_MAX) * 0.5)
  // Concentrate vertices under the narrow moat, so a triangle cannot bridge
  // the outer walk and the rocks. Keep distant terrain at its original cost.
  const [mx, mz] = MONKEY_HILL.center
  function refine(v, c) {
    const d = Math.abs(v - c)
    if (d > 102) return v
    return (
      c +
      Math.sign(v - c) * (d < 72 ? d * 0.39 : 28.08 + ((d - 72) * 73.92) / 30)
    )
  }
  const pos = ground.attributes.position
  const colors = []
  for (let i = 0; i < pos.count; i++) {
    const x = refine(pos.getX(i), mx),
      z = refine(pos.getZ(i), mz)
    const y = height(x, z)
    // Recess the coarse terrain below the constructed plaza and its steps.
    const forecourt = z > 315 && z < 349 && Math.abs(x - 444) < 19.8
    pos.setXYZ(i, x, forecourt ? Math.min(y, 11.9) : y, z)
    const insidePark = pip(x, z, ZOO_BOUNDARY)
    const inForest = pip(x, z, FOREST_ZONE)
    const nearRock =
      pip(x, z, CLIFFS.bare_rock) || polyEdgeDist(x, z, CLIFFS.south_cliff) < 9
    // Compute local slope tint
    const sx = height(x + 3, z) - height(x - 3, z)
    const sz = height(x, z + 3) - height(x, z - 3)
    const slope = Math.hypot(sx, sz) / 6
    const n =
      0.88 + 0.08 * Math.sin(x * 0.14) * Math.cos(z * 0.12) + rand() * 0.09
    if (nearRock || slope > 0.42) {
      // Exposed Kunming karst limestone tint
      colors.push(0.56 * n, 0.55 * n, 0.51 * n)
    } else if (!insidePark) {
      // Softly muted urban perimeter outside park wall
      colors.push(0.52 * n, 0.58 * n, 0.44 * n)
    } else if (inForest) {
      colors.push(0.46 * n, 0.57 * n, 0.34 * n)
    } else {
      colors.push(0.58 * n, 0.67 * n, 0.39 * n)
    }
  }
  const faces = []
  for (let i = 0; i < ground.index.count; i += 3) {
    const ids = [
      ground.index.getX(i),
      ground.index.getX(i + 1),
      ground.index.getX(i + 2),
    ]
    const cx = ids.reduce((v, j) => v + pos.getX(j), 0) / 3
    const cz = ids.reduce((v, j) => v + pos.getZ(j), 0) / 3
    // Excavate Monkey Hill moat & wall pit completely so 3.4 m moat has zero terrain overlap
    if (
      Math.abs(cx - mx) < 28 &&
      Math.abs(cz - mz) < 28 &&
      (isInsideMonkeyWall(cx, cz) ||
        ids.some((j) => isInsideMonkeyWall(pos.getX(j), pos.getZ(j))))
    )
      continue
    faces.push(...ids)
  }
  ground.setIndex(faces)
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  ground.computeVertexNormals()
  const land = new T.Mesh(ground, groundMaterial())
  land.receiveShadow = true
  scene.add(land)

  buildCity(scene)
  const updateSky = sky(scene)
  const wind = { value: 0 }
  const trees = forest(scene, wind)
  const special = {
    hedge: trees.hedge,
  }
  shapes.hedge.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      [0.96, 0.96, 0.96, 0.96, 0.96, 0.96, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3],
      3,
    ),
  )

  const clear = buildClearanceGrid()

  // 2. All 103 real OSM walkways & 18 3D stepped staircases
  const mainGeos = [],
    footGeos = []
  for (const p of PATHS) {
    if (p.id === 37277942) continue // paved forecourt
    if (p.kind === 'main')
      mainGeos.push(ribbonGeo(p.pts, p.width, 0.09, 4, 5.1))
    else if (p.kind === 'footway')
      footGeos.push(ribbonGeo(p.pts, p.width, 0.08, 3.6, 3.6))
  }
  const mainMat = pathMaterial()
  mainMat.polygonOffset = true
  mainMat.polygonOffsetFactor = -1
  if (mainGeos.length) {
    const m = new T.Mesh(mergeGeometries(mainGeos), mainMat)
    m.receiveShadow = true
    scene.add(m)
    mainGeos.forEach((g) => g.dispose())
  }
  const flagTex = flagstoneTex()
  flagTex.repeat.set(1, 1)
  const footMat = new T.MeshStandardMaterial({
    map: flagTex,
    bumpMap: flagTex,
    bumpScale: 0.035,
    roughness: 0.9,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
  if (footGeos.length) {
    const f = new T.Mesh(mergeGeometries(footGeos), footMat)
    f.receiveShadow = true
    scene.add(f)
    footGeos.forEach((g) => g.dispose())
  }
  buildStepsMeshes(scene)

  // Warm lantern glass material (dims in spring sun, glows warmly at sunset)
  const lanternGlassMat = new T.MeshStandardMaterial({
    color: 0xf6e6c4,
    emissive: 0xffb357,
    emissiveIntensity: 0.08,
    roughness: 0.35,
  })
  const lanternGlasses = []

  // Place classic park lanterns & benches along tour route, clearing 12 m around stop viewpoints
  const nearAnyStop = (x, z, rad = 12) =>
    stops.some((s) => Math.hypot(x - s.x, z - s.z) < rad)
  const length = route.getLength()
  function frame(m) {
    const t = (((m % length) + length) % length) / length
    const p = route.getPointAt(t),
      v = route.getTangentAt(t)
    return (offset) => new V(p.x + offset * v.z, 0, p.z - offset * v.x)
  }
  for (let j = 0, n = Math.ceil(length); j <= n; j += 1) {
    const at = frame((j * length) / n)
    if (at(0).z > 296) continue
    const tangent = route.getTangentAt(j / n)
    const angle = Math.atan2(tangent.x, tangent.z)
    for (const side of [-1, 1]) {
      const pLamp = at(side * 2.55)
      if (
        j % 44 === (side === 1 ? 18 : 38) &&
        !isInsideMonkeyWall(pLamp.x, pLamp.z) &&
        !nearAnyStop(pLamp.x, pLamp.z, 12)
      ) {
        const y = height(pLamp.x, pLamp.z)
        add('pole', 0x343d3a, pLamp.x, y + 1.35, pLamp.z, 0.065, 2.7, 0.065)
        add('pole', 0x333634, pLamp.x, y + 0.29, pLamp.z, 0.136, 0.68, 0.136)
        add('box', 0x323b37, pLamp.x, y + 2.54, pLamp.z, 0.45, 0.075, 0.45)
        const lm = new T.Matrix4().compose(
          new V(pLamp.x, y + 2.84, pLamp.z),
          new T.Quaternion(),
          new V(0.37, 0.55, 0.37),
        )
        lanternGlasses.push(lm)
        add('roof', 0x314b46, pLamp.x, y + 3.24, pLamp.z, 0.47, 0.3, 0.47)
      }
      if (
        benchSite(j, side) &&
        !isInsideMonkeyWall(pLamp.x, pLamp.z) &&
        !nearAnyStop(pLamp.x, pLamp.z, 11)
      ) {
        const bp = at(side * 3.15)
        if (!pip(bp.x, bp.z, WATER.pond.pts)) bench(add, bp, angle, side)
      }
    }
  }
  if (lanternGlasses.length) {
    const lMesh = new T.InstancedMesh(
      shapes.box,
      lanternGlassMat,
      lanternGlasses.length,
    )
    lanternGlasses.forEach((m, i) => lMesh.setMatrixAt(i, m))
    scene.add(lMesh)
  }

  // Authentic wooden directional signposts at 5 major intersections
  function signpost(x, z, yaw, lines) {
    const y = height(x, z)
    add('pole', 0x473426, x, y + 1.25, z, 0.08, 2.5, 0.08)
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 192
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#334d3e'
    ctx.fillRect(0, 0, 512, 192)
    ctx.strokeStyle = '#d8c392'
    ctx.lineWidth = 6
    ctx.strokeRect(8, 8, 496, 176)
    ctx.fillStyle = '#fff5dc'
    ctx.font = 'bold 34px "Noto Sans CJK SC", sans-serif'
    ctx.textBaseline = 'middle'
    lines.forEach((line, i) => {
      ctx.fillText(line, 28, 50 + i * 52)
    })
    const tex = new T.CanvasTexture(c)
    tex.colorSpace = T.SRGBColorSpace
    const board = new T.Mesh(
      new T.BoxGeometry(1.45, 0.56, 0.08),
      new T.MeshStandardMaterial({ map: tex, roughness: 0.72 }),
    )
    board.position.set(x, y + 2.05, z)
    board.rotation.y = yaw
    board.castShadow = true
    scene.add(board)
  }
  signpost(428, 206, -0.8, [
    '← 水禽池 · 小熊猫馆',
    '↑ 猴山 · 樱花大道',
    '→ 东门出口',
  ])
  signpost(366, 67, -1.2, [
    '↑ 猴山 · 猴馆',
    '← 圆通花潮 · 纪念碑',
    '↓ 水禽池 · 东门',
  ])
  signpost(158, -12, -0.5, [
    '↑ 北门樱花长阶',
    '← 犀牛馆 · 大象馆',
    '↓ 抗战纪念碑',
  ])
  signpost(-162, -6, 0.4, [
    '↑ 高空游览车（42 m）',
    '← 唐继尧墓 · 孔雀园',
    '→ 圆通山石牌坊',
  ])
  signpost(46, -152, 0.1, [
    '↑ 北门 · 鼓楼路',
    '↓ 104 m 樱花长阶',
    '→ 长颈鹿馆 · 犀牛馆',
  ])

  // 3. Authentic "圆通樱潮" Cherry Blossom Corridor + Evergreen Woodland
  function tree(x, z, kind, size, near = false) {
    trees.plant(x, z, kind, size, near)
  }
  function spray(p, size, azimuth, lean) {
    const q = new T.Quaternion().setFromEuler(
      new T.Euler(lean, azimuth, rand() - 0.5, 'YXZ'),
    )
    const mid = new V(0, size * 0.48, 0).applyQuaternion(q).add(p)
    add(
      'hedge',
      new T.Color().setScalar(0.72 + rand() * 0.32),
      ...mid,
      size * 1.18,
      size,
      1,
      q,
    )
  }

  // Dense avenue blossom trees lining the curated cherry blossom route segments
  for (let m = 0; m < length; m += 9.5) {
    const at = frame(m)
    for (const side of [-1, 1]) {
      const p = at(side * (4.8 + rand() * 2.1))
      const inB = isBlossomZone(p.x, p.z)
      if (!pip(p.x, p.z, ZOO_BOUNDARY)) continue
      if (polyEdgeDist(p.x, p.z, MONKEY_HILL.wall) < 5.5) continue
      if (pip(p.x, p.z, MONKEY_HILL.wall)) continue
      if (pip(p.x, p.z, WATER.pond.pts)) continue
      if (
        polyEdgeDist(p.x, p.z, ENCLOSURES.elephant_main.pts) < 1.5 ||
        pip(p.x, p.z, ENCLOSURES.elephant_main.pts)
      )
        continue
      if (pip(p.x, p.z, ENCLOSURES.rhino.pts)) continue
      if (pip(p.x, p.z, ENCLOSURES.giraffe.pts)) continue
      if (Math.hypot(p.x - RIDES.ferris.pos[0], p.z - RIDES.ferris.pos[1]) < 26)
        continue
      if (Math.hypot(p.x - RIDES.swing.pos[0], p.z - RIDES.swing.pos[1]) < 14)
        continue
      if (
        Math.hypot(
          p.x - MONUMENTS.tomb.center[0],
          p.z - MONUMENTS.tomb.center[1],
        ) < 15
      )
        continue
      if (
        Math.hypot(
          p.x - MONUMENTS.gates.east_entry.center[0],
          p.z - MONUMENTS.gates.east_entry.center[1],
        ) < 17
      )
        continue
      if (
        stops.some(
          (s) =>
            s.id !== 'sakura' &&
            (Math.hypot(p.x - s.look[0], p.z - s.look[1]) < 14 ||
              Math.hypot(
                p.x - (s.x + s.look[0]) * 0.5,
                p.z - (s.z + s.look[1]) * 0.5,
              ) < (['east', 'wheel', 'hill'].includes(s.id) ? 11 : 6)),
        )
      )
        continue
      if (inB || rand() < 0.35) {
        tree(
          p.x,
          p.z,
          inB ? (rand() < 0.58 ? 0 : 1) : 2,
          0.92 + rand() * 0.25,
          true,
        )
      }
    }
  }

  // Park-wide woodland distribution matching OSM boundary & forest zone
  for (let i = 0; i < 3100; i++) {
    const x = X_MIN + 40 + rand() * (X_MAX - X_MIN - 80)
    const z = Z_MIN + 40 + rand() * (Z_MAX - Z_MIN - 80)
    if (clear(x, z) || (z > 295 && Math.abs(x - 444) < 21)) continue
    const inPark = pip(x, z, ZOO_BOUNDARY)
    const inB = isBlossomZone(x, z)
    if (inPark) {
      const kind = inB
        ? rand() < 0.45
          ? 0
          : rand() < 0.72
            ? 1
            : 2
        : rand() < 0.08
          ? 0
          : 2
      tree(x, z, kind, 0.85 + rand() * 1.45, inB)
      if (rand() < 0.55) {
        for (let j = 0; j < 3; j++) {
          const a = j * 2.1 + rand()
          const px = x + Math.sin(a) * 1.8,
            pz = z + Math.cos(a) * 1.8
          if (!clear(px, pz))
            spray(
              new V(px, height(px, pz) - 0.12, pz),
              1.1 + rand() * 1.3,
              a,
              0.62,
            )
        }
      }
    } else if (polyEdgeDist(x, z, ZOO_BOUNDARY) < 55 && rand() < 0.65) {
      tree(x, z, 2, 1.15 + rand() * 1.35, false)
    }
  }

  // 4. Sculpted South Cliff (way/1568685076) & Bare Rock Outcrop (way/1205146752)
  const sand = grain('sand')
  sand.repeat.set(2, 2)
  const rockMat = new T.MeshStandardMaterial({
    map: sand,
    bumpMap: sand,
    bumpScale: 0.08,
    color: 0x99958c,
    roughness: 0.96,
  })
  const cliffGeos = []
  const rockBase = new T.IcosahedronGeometry(1, 2)
  for (let i = 0; i < CLIFFS.south_cliff.length; i++) {
    const [cx, cz] = CLIFFS.south_cliff[i]
    const g = rockBase.clone()
    g.scale(3.4 + (i % 3) * 1.6, 2.2 + (i % 4) * 0.9, 3.0 + (i % 2) * 1.4)
    g.rotateY(i * 1.3)
    g.translate(cx, height(cx, cz) + 0.4, cz)
    cliffGeos.push(g)
  }
  for (let i = 0; i < CLIFFS.bare_rock.length; i += 2) {
    const [bx, bz] = CLIFFS.bare_rock[i]
    const g = rockBase.clone()
    g.scale(2.8 + (i % 3) * 1.2, 1.5 + (i % 2) * 0.8, 2.5)
    g.rotateY(i * 0.9)
    g.translate(bx, height(bx, bz) + 0.1, bz)
    cliffGeos.push(g)
  }
  rockBase.dispose()
  if (cliffGeos.length) {
    const cm = new T.Mesh(mergeGeometries(cliffGeos), rockMat)
    cm.castShadow = cm.receiveShadow = true
    scene.add(cm)
    cliffGeos.forEach((g) => g.dispose())
  }

  // 5. Real-scale Architecture (gates, 3 stone archways, memorials, tomb, pond, 42m wheel, swing, textured buildings)
  const {
    spinWheel,
    spinSwing,
    waterMat,
    update: updateArch,
  } = buildArchitecture(scene, height, wind)
  animations.push(updateArch)

  // 6. All Animal Exhibits on exact OSM polygons (including double-contour Monkey Hill)
  animations.push(...buildAllHabitats(scene))

  for (const side of [-1, 1])
    for (let i = 0; i < 7; i++)
      tree(
        444 + side * (17.2 + rand() * 3),
        326 - 9 * i,
        2,
        1.65 + rand() * 0.5,
        true,
      )
  // Mature trees framing the yards in the elephant and giraffe hall photos,
  // and the strip of planting between the primate house and its promenade.
  for (const [x, z, size] of [
    [379.5, 26.8, 1.26],
    [389.2, 35.6, 1.18],
    [396.2, 40.9, 1.08],
    [406, 49, 1.31],
    [371.4, 28.7, 1.48],
    [363.1, 30.3, 1.23],
    [353, 32.6, 1.52],
    [140, -121, 1.56],
    [148, -133, 1.98],
    [160, -125, 1.82],
    [168, -121, 1.24],
    [175, -114, 2.05],
    [185, -110.2, 1.46],
    [189.7, -107, 1.67],
    [-257, -108, 1.92],
    [-249, -106, 1.78],
    [-236, -109, 2.18],
    [-222, -109, 1.65],
    [-212, -113, 1.38],
    [-121, -125, 1.56],
    [-142, -126, 1.85],
    [-96, -103, 1.24],
  ])
    tree(x, z, 2, size, true)
  const drawTrees = trees.finish()
  const garden = borderPlanting(
    scene,
    route,
    wind,
    (x, z) => !isBlossomZone(x, z) || isInsideMonkeyWall(x, z),
  )

  for (const { shape, items } of groups.values()) {
    const mesh = new T.InstancedMesh(
      shapes[shape],
      special[shape] || material,
      items.length,
    )
    items.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c)
    })
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData.shortRange = shape === 'hedge'
    scene.add(mesh)
    mesh.computeBoundingSphere()
    tiles.push(mesh)
  }

  return {
    spinWheel,
    spinSwing,
    setMood(sunsetFactor, sunDir, fogColor, fogDensity) {
      updateSky.setMood(sunsetFactor, sunDir)
      if (waterMat) waterMat.setMood(sunsetFactor, sunDir, fogColor, fogDensity)
      lanternGlassMat.emissiveIntensity = 0.08 + sunsetFactor * 1.45
    },
    update(time, camera) {
      wind.value = time
      updateSky(camera)
      drawTrees(camera)
      garden(camera.position)
      for (const tile of tiles)
        tile.visible =
          tile.boundingSphere.center.distanceTo(camera.position) <
          (tile.userData.shortRange ? 55 : camera.far) +
            tile.boundingSphere.radius
      animations.forEach((fn) => fn(time))
    },
  }
}
