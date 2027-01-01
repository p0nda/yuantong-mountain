import * as T from 'three'
import { height, plazaLevel, pip, polyEdgeDist } from './park.js'
import {
  CLIFFS,
  ENCLOSURES,
  FOREST_ZONE,
  MONKEY_HILL,
  MONUMENTS,
  PATHS,
  ZOO_BOUNDARY,
} from './park-data.js'

// Vertices coincide with the 10 m DEM grid. The finer bands span the entire
// axis so adjacent patches always have identical edge samples (no T joints).
const cell = 0.625
function axis(min, max, limit, detail, gate) {
  const points = [],
    lookup = new Uint16Array((max - min) / cell)
  for (let v = min; v < max; ) {
    const next =
      v +
      (v >= detail[0] && v < detail[1]
        ? cell
        : v >= gate[0] && v < gate[1]
          ? 1.25
          : v < -limit || v >= limit
            ? 5
            : 2.5)
    lookup.fill(points.length, (v - min) / cell, (next - min) / cell)
    points.push(v)
    v = next
  }
  points.push(max)
  return { points, index: (v) => lookup[Math.floor((v - min) / cell)] }
}
const X = axis(-580, 580, 500, [360, 407.5], [417.5, 470])
const Z = axis(-400, 400, 350, [32.5, 72.5], [310, 355])
const xs = X.points,
  zs = Z.points,
  nx = xs.length,
  nz = zs.length
const ribbons = new WeakMap()

// Cache the two edges used for both grading the soil and meshing the walk.
function edges(pts, width, offset) {
  const cache = ribbons.get(pts)
  if (cache?.width === width && cache.offset === offset) return cache.rows
  const dense = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const [x, z] = pts[i - 1],
      dx = pts[i][0] - x,
      dz = pts[i][1] - z
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 3.5))
    for (let j = 1; j <= n; j++)
      dense.push([x + (dx * j) / n, z + (dz * j) / n])
  }
  let distance = 0
  const rows = dense.map(([x, z], i) => {
    const a = dense[Math.max(0, i - 1)],
      b = dense[Math.min(i + 1, dense.length - 1)]
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      scale = (width * 0.5) / (Math.hypot(dx, dz) || 1)
    distance += Math.hypot(x - a[0], z - a[1])
    const point = (k) => {
      const px = x - dz * k,
        pz = z + dx * k
      return [px, height(px, pz) + offset, pz]
    }
    return { left: point(-scale), right: point(scale), distance }
  })
  ribbons.set(pts, { width, offset, rows })
  return rows
}

// Shared by the mesh check and the live scene. The forecourt has its
// own paving and the stairs are individual treads.
export function pavedPath({ pts, width, kind, id }) {
  if (id === 37277942 || kind === 'steps') return null
  const main = kind === 'main'
  const rows = edges(pts, width, main ? 0.09 : 0.08)
  const uvAcross = main ? 5.1 : 1,
    uvAlong = main ? 4 : 1
  const xyz = [],
    uv = [],
    index = []
  const half = (width * 0.5) / uvAcross
  // Separate shoulder vertices keep the vertical normals off the paving.
  for (const [i, { left, right, distance }] of rows.entries()) {
    const v = distance / uvAlong
    xyz.push(...left, ...right)
    uv.push(0.5 - half, v, 0.5 + half, v)
    if (i) {
      const k = 2 * i - 2
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  for (const side of ['left', 'right']) {
    for (const [i, row] of rows.entries()) {
      const [x, y, z] = row[side],
        v = row.distance / uvAlong
      // The steepest terrace by the carnivore yards needs about 1.8 m.
      const depth = 2.15
      const k = xyz.length / 3
      xyz.push(x, y, z, x, y - depth, z)
      uv.push(0.5, v, 0.5 + depth / uvAcross, v)
      if (i) {
        if (side === 'right') index.push(k - 2, k - 1, k, k, k - 1, k + 1)
        else index.push(k - 2, k, k - 1, k - 1, k, k + 1)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.userData.pavingIndices = (rows.length - 1) * 6
  // OSM way 1137593407 overlaps two animal yards. Preserve the line
  // on the map, but show the yard floor above it inside the fences.
  if (id === 1137593407) {
    const pos = geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i)
      if (ENCLOSURES.carnivore.some((e) => pip(x, z, e.pts)))
        pos.setY(i, pos.getY(i) - 0.045)
    }
  }
  geometry.computeVertexNormals()
  return geometry
}

// Lower just the terrain triangle under a protrusion. Heights are evaluated
// against the two actual paving triangles, including across sloped curves.
function gradePaths(y) {
  function clear(x, z, level) {
    const i = X.index(x),
      j = Z.index(z)
    if (i === undefined || j === undefined) return
    const u = (x - xs[i]) / (xs[i + 1] - xs[i]),
      v = (z - zs[j]) / (zs[j + 1] - zs[j])
    const k = i + j * nx,
      a = k + 1,
      b = k + nx
    const c = u + v < 1 ? k : k + nx + 1
    const wa = c === k ? u : 1 - v,
      wb = c === k ? v : 1 - u,
      wc = 1 - wa - wb
    const excess = y[a] * wa + y[b] * wb + y[c] * wc - level + 0.018
    if (excess <= 0) return
    const cut = excess / (wa * wa + wb * wb + wc * wc)
    y[a] -= cut * wa
    y[b] -= cut * wb
    y[c] -= cut * wc
  }
  function triangle(a, b, c) {
    const n = Math.max(
      1,
      Math.ceil(
        Math.max(
          Math.hypot(a[0] - b[0], a[2] - b[2]),
          Math.hypot(a[0] - c[0], a[2] - c[2]),
        ) / 0.25,
      ),
    )
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n,
          v = j / n,
          w = 1 - u - v
        clear(
          a[0] * w + b[0] * u + c[0] * v,
          a[2] * w + b[2] * u + c[2] * v,
          a[1] * w + b[1] * u + c[1] * v,
        )
      }
  }
  for (const { id, pts, kind, width } of PATHS) {
    if (id === 37277942) continue
    if (kind === 'steps') {
      for (let i = 1; i < pts.length; i++) {
        const [x, z] = pts[i - 1],
          dx = pts[i][0] - x,
          dz = pts[i][1] - z
        const len = Math.hypot(dx, dz)
        if (len < 0.4) continue
        const n = Math.max(2, Math.round(len / 0.65))
        for (let j = 0; j < n; j++) {
          const t = (j + 0.5) / n,
            px = x + t * dx,
            pz = z + t * dz,
            top = height(px, pz) + 0.17
          for (let k = -6; k <= 6; k++)
            for (const offset of [-0.5, 0, 0.5]) {
              const w = (width * k) / (12 * len)
              clear(
                px - w * dz + (offset * dx) / n,
                pz + w * dx + (offset * dz) / n,
                top,
              )
            }
        }
      }
    } else {
      const rows = edges(pts, width, kind === 'main' ? 0.09 : 0.08)
      for (let i = 1; i < rows.length; i++) {
        const a = rows[i - 1],
          b = rows[i]
        triangle(a.left, a.right, b.left)
        triangle(b.right, a.right, b.left)
      }
    }
  }
}

// Scanline fill for color masks avoids a polygon walk at every DEM sample.
function mask(poly) {
  const result = new Uint8Array(nx * nz)
  for (const [j, z] of zs.entries()) {
    const hits = []
    for (let i = 0; i < poly.length; i++) {
      const [a, b] = poly[i],
        [c, d] = poly[(i + 1) % poly.length]
      if (b > z !== d > z) hits.push(a + ((c - a) * (z - b)) / (d - b))
    }
    hits.sort((a, b) => a - b)
    for (let i = 0; i < hits.length; i += 2) {
      const k = j * nx
      const first = (x) =>
        x <= xs[0] ? 0 : x >= xs[nx - 1] ? nx : X.index(x) + 1
      result.fill(1, k + first(hits[i]), k + first(hits[i + 1]))
    }
  }
  return result
}

export function buildGround(scene, material) {
  const count = nx * nz,
    y = new Float32Array(count)
  const [ex, ez] = MONUMENTS.gates.east_outer.pos
  const c = Math.cos(0.115),
    s = Math.sin(0.115)
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = xs[i],
        z = zs[j]
      const u = (x - ex) * c - (z - ez) * s,
        v = (z - ez) * c + (x - ex) * s
      let h = height(x, z)
      // Match the local axes and width of the two slabs and eight treads.
      if (Math.abs(u) < 23.5 && v > 2.4 && v < 28.7)
        h = Math.min(h, plazaLevel + 0.05)
      y[j * nx + i] = h
    }
  gradePaths(y)
  const park = mask(ZOO_BOUNDARY),
    forest = mask(FOREST_ZONE),
    rock = mask(CLIFFS.bare_rock)
  const xyz = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    colors = new Float32Array(count * 3),
    uv = new Float32Array(count * 2)
  let seed = 884
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = xs[i],
        z = zs[j],
        k = i + j * nx
      const l = Math.max(i - 1, 0),
        r = Math.min(i + 1, nx - 1),
        a = Math.max(j - 1, 0),
        b = Math.min(j + 1, nz - 1)
      const dx = (y[r + j * nx] - y[l + j * nx]) / (xs[r] - xs[l])
      const dz = (y[i + b * nx] - y[i + a * nx]) / (zs[b] - zs[a])
      const len = 1 / Math.sqrt(1 + dx * dx + dz * dz)
      xyz.set([x, y[k], z], 3 * k)
      normals.set([-len * dx, len, -len * dz], 3 * k)
      uv.set([(x + 580) / 1160, (400 - z) / 800], 2 * k)
      const cliff =
        rock[k] ||
        dx * dx + dz * dz > 0.42 ** 2 ||
        (x > 110 &&
          x < 262 &&
          z > 98 &&
          z < 197 &&
          polyEdgeDist(x, z, CLIFFS.south_cliff) < 9)
      const light =
        0.88 +
        0.08 * Math.sin(x * 0.14) * Math.cos(z * 0.12) +
        (0.09 * (seed = (seed * 16807) % 2147483647)) / 2147483647
      const tint = cliff
        ? [0.56, 0.55, 0.51]
        : !park[k]
          ? [0.52, 0.58, 0.44]
          : forest[k]
            ? [0.46, 0.57, 0.34]
            : [0.58, 0.67, 0.39]
      for (let d = 0; d < 3; d++) colors[3 * k + d] = light * tint[d]
    }
  const attrs = {
    position: new T.BufferAttribute(xyz, 3),
    normal: new T.BufferAttribute(normals, 3),
    color: new T.BufferAttribute(colors, 3),
    uv: new T.BufferAttribute(uv, 2),
  }
  const [mx, mz] = MONKEY_HILL.center
  const wall = MONKEY_HILL.wall
  const land = new T.Group()
  land.name = 'Yuantong DEM'
  // Share the four vertex buffers. Only index lists and culling bounds are
  // per-tile. Explicit boxes avoid scanning the park for each tile's sphere.
  const size = 48
  for (let j = 0; j < nz - 1; j += size)
    for (let i = 0; i < nx - 1; i += size) {
      const lastX = Math.min(i + size, nx - 1),
        lastZ = Math.min(j + size, nz - 1)
      const indices = []
      let min = Infinity,
        max = -Infinity
      for (let b = j; b <= lastZ; b++)
        for (let a = i; a <= lastX; a++) {
          const k = a + b * nx
          min = Math.min(min, y[k])
          max = Math.max(max, y[k])
          if (a === lastX || b === lastZ) continue
          const x = (xs[a] + xs[a + 1]) / 2,
            z = (zs[b] + zs[b + 1]) / 2
          // Half-diagonal conservative clearance. The paved 3.8 m deck covers
          // the sub-metre gap beyond the precise retaining-wall polygon.
          if (
            Math.abs(x - mx) < 22 &&
            Math.abs(z - mz) < 20 &&
            (pip(x, z, wall) || polyEdgeDist(x, z, wall) < cell * Math.SQRT1_2)
          )
            continue
          indices.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1)
        }
      if (!indices.length) continue
      const geo = new T.BufferGeometry()
      for (const [name, attr] of Object.entries(attrs))
        geo.setAttribute(name, attr)
      geo.setIndex(indices)
      geo.boundingBox = new T.Box3(
        new T.Vector3(xs[i], min, zs[j]),
        new T.Vector3(xs[lastX], max, zs[lastZ]),
      )
      geo.boundingSphere = geo.boundingBox.getBoundingSphere(new T.Sphere())
      const tile = new T.Mesh(geo, material)
      tile.receiveShadow = true
      land.add(tile)
    }
  scene.add(land)
  return land
}
