import { buildGround, pavedPath } from './terrain.js'
import { buildCity } from './city.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { groundMaterial, pathMaterial, footwaySurface } from './surfaces.js'
import { grain, sky } from './materials.js'
import { forest } from './forest.js'
import { buildArchitecture } from './architecture.js'
import { borderPlanting, bench, benchSite } from './garden.js'
import { stops, height, pip, polyEdgeDist } from './park.js'
import {
  ZOO_BOUNDARY,
  MONKEY_HILL,
  PATHS,
  ENCLOSURES,
  WATER,
  CLIFFS,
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

// The coarse grid is fine for scattered forest cover. Along a path edge,
// test the actual segment and half-width so narrow beds stay off the paving.
function pathMask() {
  const bins = new Map()
  const key = (x, z) => Math.floor(x / 16) + 128 * Math.floor(z / 16)
  for (const { pts, width } of PATHS) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1],
        [bx, bz] = pts[i]
      const dx = bx - ax,
        dz = bz - az,
        r = width / 2
      const segment = { ax, az, dx, dz, r, l2: dx * dx + dz * dz || 1 }
      for (
        let x = Math.floor((Math.min(ax, bx) - r - 2) / 16);
        x <= Math.floor((Math.max(ax, bx) + r + 2) / 16);
        x++
      )
        for (
          let z = Math.floor((Math.min(az, bz) - r - 2) / 16);
          z <= Math.floor((Math.max(az, bz) + r + 2) / 16);
          z++
        ) {
          const k = x + 128 * z
          if (!bins.has(k)) bins.set(k, [])
          bins.get(k).push(segment)
        }
    }
  }
  return (x, z, margin) =>
    bins.get(key(x, z))?.some(({ ax, az, dx, dz, r, l2 }) => {
      const t = T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1)
      return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 < (r + margin) ** 2
    }) ?? false
}

// Build real 3D stepped granite stairs & iron handrails for all mapped staircases.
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
  // Keep the existing planting seed independent of terrain tessellation.
  let seed = 1564178422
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

  const turf = groundMaterial()
  buildGround(scene, turf)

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
  const onPath = pathMask()

  // 2. Mapped walkways and stairs
  const mainGeos = [],
    footGeos = []
  for (const p of PATHS) {
    const road = pavedPath(p)
    if (!road) continue
    const batch = p.kind === 'main' ? mainGeos : footGeos
    batch.push(road)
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
  const footMat = footwaySurface()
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
      if (!pip(p.x, p.z, ZOO_BOUNDARY) || onPath(p.x, p.z, 0.7)) continue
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
    [-122, -124, 1.56],
    [-142, -122, 1.85],
    [-96, -103, 1.24],
  ])
    tree(x, z, 2, size, true)
  // Layered planting on the landward side of the enclosures. The bands
  // follow the mapped edges. Individual trunks and shrubs are estimates.
  const buffers = [
    [-155, -119, -114, -124],
    [-151, -115, -116, -118],
    [-107, -106, -60, -92],
    [-104, -100, -63, -87],
    [132, -143, 197, -105],
    [143, -136, 191, -108],
    [46, -85, 93, -90],
    [52, -92, 100, -98],
    [-268, -103, -211, -105],
    [344, 26, 387, 26],
  ]
  const yards = [
    ...ENCLOSURES.carnivore,
    ENCLOSURES.giraffe,
    ENCLOSURES.rhino,
    ENCLOSURES.elephant_main,
    ENCLOSURES.elephant_west,
    ...BUILDINGS,
  ]
  for (const [ax, az, bx, bz] of buffers) {
    const len = Math.hypot(bx - ax, bz - az)
    for (let m = 0; m < len; m += 0.86 + rand() * 0.65) {
      const t = m / len,
        x = ax + (bx - ax) * t + rand() * 2 - 1,
        z = az + (bz - az) * t + rand() * 3 - 1.5
      if (onPath(x, z, 0.72) || yards.some((y) => pip(x, z, y.pts))) continue
      const scale = 0.65 + rand() ** 2 * 1.38
      if (rand() < 0.19 && !onPath(x, z, 1.2))
        tree(x, z, 2, 0.74 + rand() * 1.06, true)
      const p = new V(x, height(x, z) - 0.09, z)
      for (let j = 0; j < 9; j++)
        spray(
          p,
          scale * (0.8 + rand() * 0.87),
          j * 2.4 + rand(),
          0.16 + rand() * 1.04,
        )
    }
  }
  const drawTrees = trees.finish(turf)
  const garden = borderPlanting(
    scene,
    route,
    wind,
    (x, z) =>
      !isBlossomZone(x, z) ||
      onPath(x, z, 0.24) ||
      isInsideMonkeyWall(x, z) ||
      pip(x, z, ENCLOSURES.rhino.pts) ||
      pip(x, z, ENCLOSURES.giraffe.pts),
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
      animations.forEach((fn) => fn(time, camera))
    },
  }
}
