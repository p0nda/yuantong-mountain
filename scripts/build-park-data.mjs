// Compile raw OSM park JSON and AWS Terrarium z=15 DEM tiles into compact ES modules:
// dem-data.js and park-data.js. Pure Node.js (zero external image/GIS dependencies).
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const osmPath = existsSync(resolve(root, 'survey/osm-park.json'))
  ? resolve(root, 'survey/osm-park.json')
  : '/tmp/osm_kunming.json'

const demDir = '/tmp/dem_tiles'
const BASE_ELEVATION = 1888

// --- Pure-JS PNG RGB/RGBA decoder (8-bit non-interlaced) ---
function paeth(a, b, c) {
  const p = a + b - c
  const pa = Math.abs(p - a),
    pb = Math.abs(p - b),
    pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  if (pb <= pc) return b
  return c
}
function decodePng(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10]
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) throw Error('Invalid PNG')
  let offset = 8,
    w = 0,
    h = 0,
    ct = 0
  const idats = []
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset)
    const type = buf.toString('ascii', offset + 4, offset + 8)
    const data = buf.subarray(offset + 8, offset + 8 + len)
    offset += 12 + len
    if (type === 'IHDR') {
      w = data.readUInt32BE(0)
      h = data.readUInt32BE(4)
      const bd = data[8]
      ct = data[9]
      const interlace = data[12]
      if (bd !== 8 || interlace !== 0 || (ct !== 2 && ct !== 6))
        throw Error(`Unsupported PNG format: bd=${bd} ct=${ct} i=${interlace}`)
    } else if (type === 'IDAT') idats.push(data)
    else if (type === 'IEND') break
  }
  const bpp = ct === 2 ? 3 : 4
  const stride = w * bpp
  const raw = inflateSync(Buffer.concat(idats))
  const out = new Uint8Array(w * h * bpp)
  let pos = 0
  for (let y = 0; y < h; y++) {
    const ft = raw[pos++]
    const row = y * stride,
      prev = (y - 1) * stride
    for (let x = 0; x < stride; x++) {
      const val = raw[pos++]
      const a = x >= bpp ? out[row + x - bpp] : 0
      const b = y > 0 ? out[prev + x] : 0
      const c = y > 0 && x >= bpp ? out[prev + x - bpp] : 0
      if (ft === 0) out[row + x] = val
      else if (ft === 1) out[row + x] = (val + a) & 255
      else if (ft === 2) out[row + x] = (val + b) & 255
      else if (ft === 3) out[row + x] = (val + ((a + b) >> 1)) & 255
      else if (ft === 4) out[row + x] = (val + paeth(a, b, c)) & 255
      else throw Error('Unknown PNG filter ' + ft)
    }
  }
  return { w, h, bpp, data: out }
}

async function loadDemTiles() {
  await mkdir(demDir, { recursive: true })
  const tiles = new Map()
  for (const tx of [25732, 25733]) {
    for (const ty of [14026, 14027]) {
      const path = `${demDir}/${tx}_${ty}.png`
      let buf
      if (existsSync(path)) buf = await readFile(path)
      else {
        const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/15/${tx}/${ty}.png`
        const res = await fetch(url)
        if (!res.ok) throw Error(`Failed DEM tile ${url}: ${res.status}`)
        buf = Buffer.from(await res.arrayBuffer())
        await writeFile(path, buf)
      }
      tiles.set(`${tx}_${ty}`, decodePng(buf))
    }
  }
  const n = 2 ** 15
  return (lon, lat) => {
    const fx = ((lon + 180) / 360) * n * 256
    const latR = (lat * Math.PI) / 180
    const fy =
      ((1 - Math.asinh(Math.tan(latR)) / Math.PI) / 2) * n * 256
    // Bilinear sample from tile pixels
    const sample = (ix, iy) => {
      const tx = Math.floor(ix / 256),
        ty = Math.floor(iy / 256)
      const px = Math.max(0, Math.min(255, ix - tx * 256))
      const py = Math.max(0, Math.min(255, iy - ty * 256))
      const t = tiles.get(`${tx}_${ty}`)
      if (!t) return BASE_ELEVATION
      const idx = (py * t.w + px) * t.bpp
      return (
        t.data[idx] * 256 + t.data[idx + 1] + t.data[idx + 2] / 256 - 32768
      )
    }
    const x0 = Math.floor(fx - 0.5),
      y0 = Math.floor(fy - 0.5)
    const tx = fx - 0.5 - x0,
      ty = fy - 0.5 - y0
    const v00 = sample(x0, y0),
      v10 = sample(x0 + 1, y0)
    const v01 = sample(x0, y0 + 1),
      v11 = sample(x0 + 1, y0 + 1)
    return (
      (v00 * (1 - tx) + v10 * tx) * (1 - ty) +
      (v01 * (1 - tx) + v11 * tx) * ty
    )
  }
}

// --- Geometry helpers ---
const round1 = (n) => Math.round(n * 10) / 10
const r2 = (p) => [round1(p[0]), round1(p[1])]

function pip(x, z, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i],
      [xj, zj] = poly[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi)
      inside = !inside
  }
  return inside
}

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax,
    dz = bz - az
  const t = Math.max(
    0,
    Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz + 1e-12)),
  )
  return Math.hypot(px - ax - t * dx, pz - az - t * dz)
}

function polyArea(pts) {
  let a = 0
  const n =
    pts.length > 2 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]
      ? pts.length - 1
      : pts.length
  for (let i = 0; i < n; i++) {
    const p = pts[i],
      q = pts[(i + 1) % n]
    a += p[0] * q[1] - q[0] * p[1]
  }
  return Math.abs(a) * 0.5
}

function openRing(pts) {
  if (
    pts.length > 1 &&
    Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.05
  )
    return pts.slice(0, -1)
  return pts.slice()
}

function centroid(pts) {
  const ring = openRing(pts)
  let cx = 0,
    cz = 0
  for (const [x, z] of ring) {
    cx += x
    cz += z
  }
  return [cx / ring.length, cz / ring.length]
}

function orientedDims(pts) {
  const ring = openRing(pts)
  const [cx, cz] = centroid(ring)
  let cxx = 0,
    czz = 0,
    cxz = 0
  for (const [x, z] of ring) {
    const dx = x - cx,
      dz = z - cz
    cxx += dx * dx
    czz += dz * dz
    cxz += dx * dz
  }
  const ang = 0.5 * Math.atan2(2 * cxz, cxx - czz)
  const ux = Math.cos(ang),
    uz = Math.sin(ang)
  const vx = -uz,
    vz = ux
  let minU = Infinity,
    maxU = -Infinity,
    minV = Infinity,
    maxV = -Infinity
  for (const [x, z] of ring) {
    const u = (x - cx) * ux + (z - cz) * uz
    const v = (x - cx) * vx + (z - cz) * vz
    if (u < minU) minU = u
    if (u > maxU) maxU = u
    if (v < minV) minV = v
    if (v > maxV) maxV = v
  }
  return {
    center: [cx, cz],
    length: maxU - minU,
    width: maxV - minV,
    axisRad: ang,
    axisDeg: (ang * 180) / Math.PI,
    area: polyArea(ring),
  }
}

// --- Load OSM & define unified WGS-84 metric projection ---
const rawOsm = JSON.parse(await readFile(osmPath, 'utf8'))
const els = rawOsm.elements
const byWayId = new Map()
const byNodeId = new Map()
for (const e of els) {
  if (e.type === 'way') byWayId.set(e.id, e)
  if (e.type === 'node') byNodeId.set(e.id, e)
}

const zooWay = byWayId.get(35842505)
if (!zooWay) throw Error('Missing zoo boundary way/35842505')
const lons = zooWay.geometry.map((p) => p.lon)
const lats = zooWay.geometry.map((p) => p.lat)
const ORIGIN = [
  Number(((Math.min(...lons) + Math.max(...lons)) / 2).toFixed(7)),
  Number(((Math.min(...lats) + Math.max(...lats)) / 2).toFixed(7)),
]
const KX = 111320 * Math.cos((ORIGIN[1] * Math.PI) / 180)
const KY = 110775
const toM = (lon, lat) => [(lon - ORIGIN[0]) * KX, (ORIGIN[1] - lat) * KY]
const toLL = (x, z) => [ORIGIN[0] + x / KX, ORIGIN[1] - z / KY]
const wayPts = (id) => {
  const w = byWayId.get(id)
  if (!w) throw Error('Missing way/' + id)
  return openRing(w.geometry.map((p) => toM(p.lon, p.lat)))
}
const wayPtsR = (id) => wayPts(id).map(r2)
const nodePt = (id) => {
  const n = byNodeId.get(id)
  if (!n) throw Error('Missing node/' + id)
  return toM(n.lon, n.lat)
}

const ZOO_BOUNDARY = wayPts(35842505)
const ZOO_BOUNDARY_R = ZOO_BOUNDARY.map(r2)

// --- DEM grid generation + Gaussian smoothing + Marching Squares contours ---
const sampleDem = await loadDemTiles()
const x0 = -600,
  z0 = -420,
  step = 10,
  nx = 121,
  nz = 85
const rawGrid = new Float64Array(nx * nz)
for (let j = 0; j < nz; j++) {
  for (let i = 0; i < nx; i++) {
    const [lon, lat] = toLL(x0 + i * step, z0 + j * step)
    rawGrid[j * nx + i] = sampleDem(lon, lat)
  }
}
// Separable Gaussian smoothing (sigma = 0.85 cell => 8.5m) to remove 8-bit DEM stair-stepping
const sigma = 0.85
const kernel = [-2, -1, 0, 1, 2].map((d) =>
  Math.exp(-(d * d) / (2 * sigma * sigma)),
)
const ksum = kernel.reduce((a, b) => a + b, 0)
const tmpGrid = new Float64Array(nx * nz)
const smoothGrid = new Float64Array(nx * nz)
for (let j = 0; j < nz; j++) {
  for (let i = 0; i < nx; i++) {
    let s = 0
    for (let k = -2; k <= 2; k++) {
      const ii = Math.max(0, Math.min(nx - 1, i + k))
      s += rawGrid[j * nx + ii] * kernel[k + 2]
    }
    tmpGrid[j * nx + i] = s / ksum
  }
}
for (let j = 0; j < nz; j++) {
  for (let i = 0; i < nx; i++) {
    let s = 0
    for (let k = -2; k <= 2; k++) {
      const jj = Math.max(0, Math.min(nz - 1, j + k))
      s += tmpGrid[jj * nx + i] * kernel[k + 2]
    }
    smoothGrid[j * nx + i] = s / ksum
  }
}
let minEle = Infinity,
  maxEle = -Infinity
for (let idx = 0; idx < smoothGrid.length; idx++) {
  if (smoothGrid[idx] < minEle) minEle = smoothGrid[idx]
  if (smoothGrid[idx] > maxEle) maxEle = smoothGrid[idx]
}
const demInts = Array.from(smoothGrid, (v) =>
  Math.round((v - BASE_ELEVATION) * 10),
)

// Marching squares contour polylines at 5m intervals inside padded park bbox
function extractContours(levels) {
  const result = []
  for (const ele of levels) {
    const segs = []
    for (let j = 0; j < nz - 1; j++) {
      const zA = z0 + j * step,
        zB = zA + step
      if (zB < -350 || zA > 350) continue
      for (let i = 0; i < nx - 1; i++) {
        const xA = x0 + i * step,
          xB = xA + step
        if (xB < -520 || xA > 520) continue
        const v00 = smoothGrid[j * nx + i] - ele
        const v10 = smoothGrid[j * nx + i + 1] - ele
        const v11 = smoothGrid[(j + 1) * nx + i + 1] - ele
        const v01 = smoothGrid[(j + 1) * nx + i] - ele
        const code =
          (v00 >= 0 ? 1 : 0) |
          (v10 >= 0 ? 2 : 0) |
          (v11 >= 0 ? 4 : 0) |
          (v01 >= 0 ? 8 : 0)
        if (code === 0 || code === 15) continue
        const interp = (va, vb) => va / (va - vb + 1e-12)
        const eTop = () => [xA + interp(v00, v10) * step, zA]
        const eRight = () => [xB, zA + interp(v10, v11) * step]
        const eBot = () => [xA + interp(v01, v11) * step, zB]
        const eLeft = () => [xA, zA + interp(v00, v01) * step]
        const add = (p, q) => {
          const mx = (p[0] + q[0]) * 0.5,
            mz = (p[1] + q[1]) * 0.5
          if (pip(mx, mz, ZOO_BOUNDARY)) segs.push([r2(p), r2(q)])
        }
        switch (code) {
          case 1:
          case 14:
            add(eLeft(), eTop())
            break
          case 2:
          case 13:
            add(eTop(), eRight())
            break
          case 3:
          case 12:
            add(eLeft(), eRight())
            break
          case 4:
          case 11:
            add(eRight(), eBot())
            break
          case 5:
            add(eLeft(), eTop())
            add(eRight(), eBot())
            break
          case 6:
          case 9:
            add(eTop(), eBot())
            break
          case 7:
          case 8:
            add(eLeft(), eBot())
            break
          case 10:
            add(eTop(), eRight())
            add(eLeft(), eBot())
            break
        }
      }
    }
    // Stitch segments into polylines
    const used = new Uint8Array(segs.length)
    const key = (p) => `${p[0]},${p[1]}`
    const adj = new Map()
    segs.forEach(([a, b], idx) => {
      for (const p of [a, b]) {
        const k = key(p)
        if (!adj.has(k)) adj.set(k, [])
        adj.get(k).push(idx)
      }
    })
    const lines = []
    for (let i = 0; i < segs.length; i++) {
      if (used[i]) continue
      used[i] = 1
      const line = [segs[i][0], segs[i][1]]
      for (const dir of [1, -1]) {
        while (true) {
          const tip = dir === 1 ? line.at(-1) : line[0]
          const next = (adj.get(key(tip)) || []).find((idx) => !used[idx])
          if (next === undefined) break
          used[next] = 1
          const [a, b] = segs[next]
          const other = key(a) === key(tip) ? b : a
          if (dir === 1) line.push(other)
          else line.unshift(other)
        }
      }
      if (line.length >= 4) lines.push(line)
    }
    if (lines.length) result.push({ ele, lines })
  }
  return result
}

const CONTOURS = extractContours([1895, 1900, 1905, 1910, 1915, 1920, 1925])

// --- Monkey Hill double contours ---
const monkeyWall = wayPts(1137593421)
const monkeyRock = wayPts(1254790749)
const wallDims = orientedDims(monkeyWall)
const rockDims = orientedDims(monkeyRock)
const moatDists = monkeyRock.map(([px, pz]) =>
  Math.min(
    ...monkeyWall.map((_, i) => {
      const [ax, az] = monkeyWall[i]
      const [bx, bz] = monkeyWall[(i + 1) % monkeyWall.length]
      return segDist(px, pz, ax, az, bx, bz)
    }),
  ),
)
moatDists.sort((a, b) => a - b)
const MONKEY_HILL = {
  wall: monkeyWall.map(r2),
  rock: monkeyRock.map(r2),
  center: r2(wallDims.center),
  metrics: {
    wallLen: round1(wallDims.length),
    wallWid: round1(wallDims.width),
    wallArea: Math.round(wallDims.area),
    rockLen: round1(rockDims.length),
    rockWid: round1(rockDims.width),
    rockArea: Math.round(rockDims.area),
    moatMin: round1(moatDists[0]),
    moatMedian: round1(
      (moatDists[Math.floor((moatDists.length - 1) / 2)] +
        moatDists[Math.floor(moatDists.length / 2)]) / 2,
    ),
    moatMax: round1(moatDists.at(-1)),
    axisDeg: round1(wallDims.axisDeg),
    axisRad: Number(wallDims.axisRad.toFixed(4)),
  },
}

// --- Walkable OSM paths inside zoo ---
const WALK_TYPES = new Set(['footway', 'steps', 'pedestrian', 'path', 'service'])
const PATHS = []
for (const e of els) {
  if (e.type !== 'way' || !e.geometry?.length) continue
  const t = e.tags || {}
  if (!WALK_TYPES.has(t.highway)) continue
  if (t.access === 'private' || t.access === 'no') continue
  const pts = e.geometry.map((p) => toM(p.lon, p.lat))
  if (!pts.some(([x, z]) => pip(x, z, ZOO_BOUNDARY))) continue
  const kind =
    t.highway === 'steps'
      ? 'steps'
      : t.highway === 'service' || t.highway === 'pedestrian'
        ? 'main'
        : 'footway'
  const width = kind === 'main' ? 4.4 : kind === 'steps' ? 3.2 : 2.8
  PATHS.push({ id: e.id, kind, width, pts: pts.map(r2), incline: t.incline || null })
}

// --- Enclosures, Water, Cliffs, Forest ---
const ENCLOSURES = {
  elephant_main: { id: 1137593406, name: '大象馆', pts: wayPtsR(1137593406) },
  elephant_west: { id: 1137593405, name: '亚洲象西展区', pts: wayPtsR(1137593405) },
  rhino: { id: 1205146733, name: '犀牛馆', pts: wayPtsR(1205146733) },
  giraffe: { id: 1152830551, name: '长颈鹿馆', pts: wayPtsR(1152830551) },
  carnivore: [
    { id: 1205146745, name: '猛兽区·东', pts: wayPtsR(1205146745) },
    { id: 1205146746, name: '猛兽区·中', pts: wayPtsR(1205146746) },
    { id: 1205146747, name: '非洲狮展区', pts: wayPtsR(1205146747) },
    { id: 1205146748, name: '猛兽区·西', pts: wayPtsR(1205146748) },
  ],
  panda: { id: 1152830484, name: '大熊猫馆（现小熊猫）', pts: wayPtsR(1152830484) },
  aviary: { id: 1137593426, name: '鸟园', pts: wayPtsR(1137593426) },
  peacock: { id: 1137593400, name: '孔雀园', pts: wayPtsR(1137593400) },
  reptile: { id: 1254790748, name: '爬行馆', pts: wayPtsR(1254790748) },
}

const WATER = {
  pond: { id: 1137593401, name: '水禽池', pts: wayPtsR(1137593401) },
}

const CLIFFS = {
  south_cliff: byWayId.get(1568685076).geometry.map((p) => r2(toM(p.lon, p.lat))),
  bare_rock: wayPtsR(1205146752),
}

const FOREST_ZONE = wayPtsR(733269576)

// --- Monuments, Pavilions, Gates ---
function nearestPathAngle(x, z) {
  let bestD = Infinity,
    bestAng = 0
  for (const p of PATHS) {
    for (let i = 0; i < p.pts.length - 1; i++) {
      const [ax, az] = p.pts[i],
        [bx, bz] = p.pts[i + 1]
      const d = segDist(x, z, ax, az, bx, bz)
      if (d < bestD) {
        bestD = d
        bestAng = Math.atan2(bx - ax, bz - az)
      }
    }
  }
  return Number(bestAng.toFixed(3))
}

const paifangNodes = [
  { id: 10722735484, label: '东牌坊' },
  { id: 10722735485, label: '西牌坊' },
  { id: 10722735486, label: '南牌坊' },
]
const luofengCenter = centroid(wayPts(735379434))
const paifangs = paifangNodes.map(({ id, label }) => {
  const [x, z] = nodePt(id)
  // Orient archway facing Luofeng Pavilion (normal perpendicular to vector toward center)
  const facing = Math.atan2(luofengCenter[0] - x, luofengCenter[1] - z)
  return { id, label, pos: r2([x, z]), height: 6.5, rot: Number(facing.toFixed(3)) }
})

const tombPts = wayPts(1031908315)
const tombDims = orientedDims(tombPts)

const MONUMENTS = {
  dianxi: {
    id: 735379431,
    name: '陆军第八军滇西战役阵亡将士纪念碑',
    center: r2(centroid(wayPts(735379431))),
    pts: wayPtsR(735379431),
  },
  dianxi_plaza: { id: 735379432, pts: wayPtsR(735379432) },
  burmese: {
    id: 10722735483,
    name: '缅甸战役中国阵亡将士碑',
    pos: r2(nodePt(10722735483)),
    height: 8.53,
  },
  paifangs,
  tomb: {
    id: 1031908315,
    name: '唐继尧墓',
    center: r2(tombDims.center),
    radius: round1((tombDims.length + tombDims.width) / 4),
    height: 5.8,
    pts: tombPts.map(r2),
  },
  city_wall: {
    id: 733269575,
    name: '明朝城墙残段',
    pts: wayPtsR(733269575),
  },
  pavilions: [
    { id: 735379434, name: '螺峰阁', kind: 'rect', center: r2(centroid(wayPts(735379434))), dims: orientedDims(wayPts(735379434)) },
    { id: 735379433, name: '忠烈碑亭', kind: 'oct', center: r2(centroid(wayPts(735379433))), dims: orientedDims(wayPts(735379433)) },
    { id: 735379436, name: '聂耳亭', kind: 'oct', center: r2(centroid(wayPts(735379436))), dims: orientedDims(wayPts(735379436)) },
    { id: 1152830470, name: '衲霞亭', kind: 'oct', center: r2(centroid(wayPts(1152830470))), dims: orientedDims(wayPts(1152830470)) },
    { id: 1568685079, name: '忠孝碑亭', kind: 'oct', center: r2(centroid(wayPts(1568685079))), dims: orientedDims(wayPts(1568685079)) },
    { id: 1568685077, name: '古亭', kind: 'oct', center: r2(centroid(wayPts(1568685077))), dims: orientedDims(wayPts(1568685077)) },
    { id: 9509730431, name: '月石亭', kind: 'oct', center: r2(nodePt(9509730431)), size: 6.4 },
    { id: 10722735496, name: '德教碑亭', kind: 'oct', center: r2(nodePt(10722735496)), size: 6.4 },
  ].map((p) => ({
    id: p.id,
    name: p.name,
    kind: p.kind,
    center: p.center,
    size: round1(p.size || Math.max(p.dims.length, p.dims.width)),
    width: round1(p.dims ? p.dims.width : p.size),
    length: round1(p.dims ? p.dims.length : p.size),
    rot: p.dims ? Number(p.dims.axisRad.toFixed(3)) : 0,
  })),
  gates: {
    east_outer: { id: 441125429, pos: r2(nodePt(441125429)) },
    east_entry: {
      id: 1568685088,
      center: r2(centroid(wayPts(1568685088))),
      rot: Number(orientedDims(wayPts(1568685088)).axisRad.toFixed(3)),
    },
    north: {
      id: 11597420167,
      pos: r2(nodePt(11597420167)),
      rot: Number(orientedDims(wayPts(1247518201)).axisRad.toFixed(3)),
    },
  },
}

// --- Rides & Amusement Park ---
const RIDES = {
  zone: wayPtsR(1031908317),
  east_playground: wayPtsR(1254790742),
  ferris: {
    id: 9509730390,
    name: '高空游览车',
    pos: r2(nodePt(9509730390)),
    height: 42,
    capacity: 112,
    rot: nearestPathAngle(...nodePt(9509730390)),
  },
  swing: {
    id: 9509730397,
    name: '飓风飞椅',
    pos: r2(nodePt(9509730397)),
    height: 13.5,
  },
  carousels: [
    { id: 9509730395, pos: r2(nodePt(9509730395)) },
    { id: 9509730396, pos: r2(nodePt(9509730396)) },
  ],
}

// --- Context Park Buildings (excluding separately sculpted pavilions/gates/monuments) ---
const EXCLUDE_BLD = new Set([
  735379436, 1152830470, 1568685077, 1568685079, 1247518201, 1568685088,
  1152830468, // waste transfer outside East Gate wall edge
])
const BUILDINGS = []
for (const e of els) {
  if (e.type !== 'way' || !e.geometry?.length) continue
  if (EXCLUDE_BLD.has(e.id)) continue
  const t = e.tags || {}
  if (!t.building && !t['building:part']) continue
  if (e.id === 1137593418 || e.id === 1137593419 || e.id === 1137593420) continue // parts covered by 1254790750 / 1137593417
  const pts = openRing(e.geometry.map((p) => toM(p.lon, p.lat)))
  if (!pts.some(([x, z]) => pip(x, z, ZOO_BOUNDARY))) continue
  const levels = Number(t['building:levels'] || 0)
  const h = levels > 0 ? levels * 3.5 : t.amenity === 'theatre' ? 10.5 : t.name?.includes('猴') ? 6.2 : t.amenity === 'toilets' ? 3.8 : 4.8
  const style =
    t.amenity === 'toilets'
      ? 'stone'
      : t.amenity === 'theatre'
        ? 'theatre'
        : t.building === 'retail' || t.amenity === 'fast_food'
          ? 'retail'
          : t.attraction === 'animal'
            ? 'house'
            : 'park'
  BUILDINGS.push({ id: e.id, name: t.name || '', style, h: round1(h), pts: pts.map(r2) })
}

// --- Build connected walkable graph & compute real Dijkstra closed TOUR_ROUTE ---
const snap = (x, z) => `${Math.round(x * 2)}_${Math.round(z * 2)}`
const gNodes = new Map() // key -> [x, z]
const adj = new Map() // key -> [{to, w, kind}]
const edgeCostMult = (kind) => (kind === 'main' ? 1.0 : kind === 'footway' ? 1.15 : 1.45)

function addEdge(a, b, kind) {
  const ka = snap(a[0], a[1]),
    kb = snap(b[0], b[1])
  if (ka === kb) return
  if (!gNodes.has(ka)) gNodes.set(ka, a)
  if (!gNodes.has(kb)) gNodes.set(kb, b)
  const d = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (!adj.has(ka)) adj.set(ka, [])
  if (!adj.has(kb)) adj.set(kb, [])
  adj.get(ka).push({ to: kb, w: d * edgeCostMult(kind), d, kind })
  adj.get(kb).push({ to: ka, w: d * edgeCostMult(kind), d, kind })
}
for (const p of PATHS) {
  for (let i = 0; i < p.pts.length - 1; i++) addEdge(p.pts[i], p.pts[i + 1], p.kind)
}
// Connect main component via DFS
const visited = new Set()
let mainComp = new Set()
for (const k of gNodes.keys()) {
  if (visited.has(k)) continue
  const comp = new Set()
  const stack = [k]
  visited.add(k)
  while (stack.length) {
    const cur = stack.pop()
    comp.add(cur)
    for (const e of adj.get(cur) || []) {
      if (!visited.has(e.to)) {
        visited.add(e.to)
        stack.push(e.to)
      }
    }
  }
  if (comp.size > mainComp.size) mainComp = comp
}

// Keep forbidden polygons to double-check route clearance
const forbidden = [
  ['monkey.wall', MONKEY_HILL.wall],
  ['elephant_main', ENCLOSURES.elephant_main.pts],
  ['elephant_west', ENCLOSURES.elephant_west.pts],
  ['rhino', ENCLOSURES.rhino.pts],
  ['giraffe', ENCLOSURES.giraffe.pts],
  ['pond', WATER.pond.pts],
  ['tomb', MONUMENTS.tomb.pts],
]

function nearestMainNode(tx, tz, filterFn = () => true) {
  let best = null,
    bestD = Infinity
  for (const k of mainComp) {
    const [x, z] = gNodes.get(k)
    if (!filterFn(x, z)) continue
    const d = Math.hypot(x - tx, z - tz)
    if (d < bestD) {
      bestD = d
      best = k
    }
  }
  if (!best) throw Error(`No node found near ${tx},${tz}`)
  return best
}

function dijkstra(start, goal) {
  const dist = new Map([[start, 0]])
  const prev = new Map()
  const done = new Set()
  const queue = [{ k: start, d: 0 }]
  while (queue.length) {
    queue.sort((a, b) => a.d - b.d)
    const { k, d } = queue.shift()
    if (done.has(k)) continue
    done.add(k)
    if (k === goal) break
    for (const e of adj.get(k) || []) {
      const nd = d + e.w
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd)
        prev.set(e.to, k)
        queue.push({ k: e.to, d: nd })
      }
    }
  }
  const path = []
  let cur = goal
  while (cur) {
    path.push(cur)
    if (cur === start) break
    cur = prev.get(cur)
  }
  path.reverse()
  if (path[0] !== start) throw Error(`Disconnected ${start} -> ${goal}`)
  return path
}

// Carefully chosen 11 stop specifications around the real OSM park loop
// (East Gate -> Waterfowl Pond -> Monkey Hill -> Blossom Ave -> Memorial ->
//  Stone Archways -> Amusement Rides -> Tang Jiyao Tomb -> Elephant -> Rhino -> North Gate)
const stopSpecs = [
  {
    id: 'east',
    name: '东门（正门）',
    category: '入口 · 地图定位',
    anchor: [440.8, 210.6],
    look: r2(MONUMENTS.gates.east_entry.center),
    lookH: 3.4,
    reference: true,
    note: '东门内侧检票棚（way/1568685088）',
  },
  {
    id: 'pond',
    name: '水禽池',
    category: '水域 · 地图定位',
    anchor: [356.8, 143.9],
    look: r2(centroid(WATER.pond.pts)),
    lookH: 0.4,
    reference: true,
    note: '水禽池（way/1137593401，约 1349㎡）与南侧小熊猫馆',
  },
  {
    id: 'monkey',
    name: '猴山',
    category: '动物 · OSM双轮廓',
    anchor: [375.9, 64.9],
    look: MONKEY_HILL.center,
    lookH: 1.8,
    reference: true,
    isMonkey: true,
    note: `地图挡墙约 ${MONKEY_HILL.metrics.wallLen}×${MONKEY_HILL.metrics.wallWid} m，岩体约 ${MONKEY_HILL.metrics.rockLen}×${MONKEY_HILL.metrics.rockWid} m`,
  },
  {
    id: 'sakura',
    name: '圆通花潮',
    category: '赏花 · 2022点位+OSM',
    anchor: [166.0, -16.4],
    look: [189.0, -5.4],
    lookH: 2.5,
    reference: true,
    note: '云南樱花与垂丝海棠主观赏大道（200×100 m 景观带）',
  },
  {
    id: 'memorial',
    name: '抗战纪念碑',
    category: '纪念地 · 地图定位',
    anchor: [168.8, 56.2],
    look: MONUMENTS.dianxi.center,
    lookH: 5.0,
    reference: true,
    note: '陆军第八军滇西战役阵亡将士纪念碑（way/735379431）',
  },
  {
    id: 'hill',
    name: '圆通山石牌坊',
    category: '文物 · OSM三座石坊',
    anchor: [20.2, 62.8],
    look: MONUMENTS.paifangs.find((pf) => pf.label === '西牌坊').pos,
    lookH: 3.4,
    reference: true,
    note: '从西南侧步道望西牌坊（6.5 m）',
  },
  {
    id: 'wheel',
    name: '高空游览车',
    category: '可游玩 · OSM 42m',
    anchor: [-169.0, -0.9],
    look: RIDES.ferris.pos,
    lookH: 18.0,
    reference: true,
    note: '42 米高空游览车（容量 112 人）与飓风飞椅',
  },
  {
    id: 'tomb',
    name: '唐继尧墓',
    category: '文物 · 地图定位',
    anchor: [-228.1, 5.4],
    look: MONUMENTS.tomb.center,
    lookH: 2.8,
    reference: true,
    note: '青石圆丘形封土堆（直径 20.2 m，高 5.8 m）',
  },
  {
    id: 'elephant',
    name: '大象馆',
    category: '动物 · OSM 3237㎡',
    anchor: [-234.9, -166.3],
    look: r2(centroid(ENCLOSURES.elephant_main.pts)),
    lookH: 1.8,
    reference: true,
    note: '亚洲象主展区（way/1137593406）与西侧分展区',
  },
  {
    id: 'rhino',
    name: '犀牛馆',
    category: '动物 · OSM 1316㎡',
    anchor: [77.3, -49.5],
    look: r2(centroid(ENCLOSURES.rhino.pts)),
    lookH: 0.9,
    reference: true,
    note: '犀牛展区（way/1205146733），西临猛兽区、东接长颈鹿馆',
  },
  {
    id: 'gate',
    name: '北门樱花长阶',
    category: '入口 · 地图定位',
    anchor: [52.0, -161.9],
    look: MONUMENTS.gates.north.pos,
    lookH: 3.4,
    reference: true,
    note: '北门（node/11597420167）与双侧 104 m 樱花石阶',
  },
]

const stopKeys = stopSpecs.map((s) =>
  nearestMainNode(
    s.anchor[0],
    s.anchor[1],
    (x, z) => !forbidden.some(([, poly]) => pip(x, z, poly)),
  ),
)

// Stitch closed circuit along shortest paths in OSM walkable network
const routeKeys = []
const stopRouteIndices = []
for (let i = 0; i < stopKeys.length; i++) {
  const from = stopKeys[i],
    to = stopKeys[(i + 1) % stopKeys.length]
  stopRouteIndices.push(routeKeys.length)
  const seg = dijkstra(from, to)
  // Append all except last node (which starts the next leg)
  for (let j = 0; j < seg.length - 1; j++) routeKeys.push(seg[j])
}

// Collapse consecutive duplicates if any & re-track stop indices
const cleanRoute = []
const cleanStopIdx = new Map()
for (let i = 0; i < routeKeys.length; i++) {
  const k = routeKeys[i]
  for (let s = 0; s < stopRouteIndices.length; s++) {
    if (stopRouteIndices[s] === i) cleanStopIdx.set(s, cleanRoute.length)
  }
  if (cleanRoute.length === 0 || cleanRoute.at(-1).k !== k) {
    cleanRoute.push({ k, pt: r2(gNodes.get(k)) })
  }
}

// Check route clearance (ensure no midpoint falls deep inside any forbidden enclosure)
let routeWarnings = 0
for (let i = 0; i < cleanRoute.length; i++) {
  const a = cleanRoute[i].pt,
    b = cleanRoute[(i + 1) % cleanRoute.length].pt
  const mx = (a[0] + b[0]) * 0.5,
    mz = (a[1] + b[1]) * 0.5
  for (const [name, poly] of forbidden) {
    if (pip(mx, mz, poly)) {
      console.warn(`WARNING: route seg ${i} enters ${name}: ${a} -> ${b}`)
      routeWarnings++
    }
  }
}

const TOUR_ROUTE = cleanRoute.map((r) => r.pt)
const STOPS = stopSpecs.map((s, i) => ({
  id: s.id,
  name: s.name,
  category: s.category,
  x: TOUR_ROUTE[cleanStopIdx.get(i)][0],
  z: TOUR_ROUTE[cleanStopIdx.get(i)][1],
  routeIndex: cleanStopIdx.get(i),
  look: s.look,
  lookH: s.lookH,
  reference: s.reference,
  ...(s.isMonkey ? { isMonkey: true } : {}),
  note: s.note,
}))

// Compute total route length
let routeLen = 0
for (let i = 0; i < TOUR_ROUTE.length; i++) {
  const a = TOUR_ROUTE[i],
    b = TOUR_ROUTE[(i + 1) % TOUR_ROUTE.length]
  routeLen += Math.hypot(b[0] - a[0], b[1] - a[1])
}

// --- Write dem-data.js ---
const demSource = `// Auto-generated from AWS Terrarium z=15 DEM tiles (smoothed sigma=0.85 cell).
// Elevation values are decimetres (0.1 m) above BASE_ELEVATION (${BASE_ELEVATION} m ASL).
export const BASE_ELEVATION = ${BASE_ELEVATION}
export const DEM = {
  x0: ${x0},
  z0: ${z0},
  step: ${step},
  nx: ${nx},
  nz: ${nz},
  minASL: ${round1(minEle)},
  maxASL: ${round1(maxEle)},
  data: [${demInts.join(',')}],
}
`
await writeFile(resolve(root, 'dem-data.js'), demSource)

// --- Write park-data.js ---
const parkSource = `// Auto-generated by scripts/build-park-data.mjs from OpenStreetMap & Terrarium DEM.
// © OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright
export const ORIGIN = ${JSON.stringify(ORIGIN)}
export const ZOO_BOUNDARY = ${JSON.stringify(ZOO_BOUNDARY_R)}
export const MONKEY_HILL = ${JSON.stringify(MONKEY_HILL)}
export const PATHS = ${JSON.stringify(PATHS)}
export const ENCLOSURES = ${JSON.stringify(ENCLOSURES)}
export const WATER = ${JSON.stringify(WATER)}
export const CLIFFS = ${JSON.stringify(CLIFFS)}
export const FOREST_ZONE = ${JSON.stringify(FOREST_ZONE)}
export const MONUMENTS = ${JSON.stringify(MONUMENTS)}
export const RIDES = ${JSON.stringify(RIDES)}
export const BUILDINGS = ${JSON.stringify(BUILDINGS)}
export const CONTOURS = ${JSON.stringify(CONTOURS)}
export const TOUR_ROUTE = ${JSON.stringify(TOUR_ROUTE)}
export const STOPS = ${JSON.stringify(STOPS)}
`
await writeFile(resolve(root, 'park-data.js'), parkSource)

console.log(`Built dem-data.js (${(demSource.length / 1024).toFixed(1)} KB, relief ${(maxEle - minEle).toFixed(1)} m)`)
console.log(`Built park-data.js (${(parkSource.length / 1024).toFixed(1)} KB)`)
console.log(`PATHS: ${PATHS.length}, BUILDINGS: ${BUILDINGS.length}, CONTOURS: ${CONTOURS.reduce((s, c) => s + c.lines.length, 0)} lines`)
console.log(`MONKEY_HILL: wall ${MONKEY_HILL.metrics.wallLen}x${MONKEY_HILL.metrics.wallWid}m (${MONKEY_HILL.metrics.wallArea}m2), rock ${MONKEY_HILL.metrics.rockLen}x${MONKEY_HILL.metrics.rockWid}m (${MONKEY_HILL.metrics.rockArea}m2), moat ${MONKEY_HILL.metrics.moatMin}-${MONKEY_HILL.metrics.moatMax}m (med ${MONKEY_HILL.metrics.moatMedian}m)`)
console.log(`TOUR_ROUTE: ${TOUR_ROUTE.length} nodes, ${routeLen.toFixed(1)} m total, ${routeWarnings} enclosure intersections`)
