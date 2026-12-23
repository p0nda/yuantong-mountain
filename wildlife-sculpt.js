import * as T from 'three'
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js'

// Blend muscle volumes into a single continuous surface. Only evaluated once
// per species. Instances share the resulting mesh, including crease shading.
const meshes = new Map()
export function sculpt(id, material, volumes, blend, resolution = 44) {
  if (meshes.has(id)) return meshes.get(id)
  const bounds = new T.Box3()
  for (const [x, y, z, w, h, l] of volumes) {
    bounds.expandByPoint(new T.Vector3(x - w, y - h, z - l))
    bounds.expandByPoint(new T.Vector3(x + w, y + h, z + l))
  }
  const center = bounds.getCenter(new T.Vector3())
  const half = bounds.getSize(new T.Vector3()).multiplyScalar(0.59)
  const surface = new MarchingCubes(resolution, material, false, false, 48000)
  surface.isolation = 0
  const field = surface.field
  field.fill(-10)
  // Signed ellipsoid distances, positive inside. Smooth maximum at joints.
  for (const [x, y, z, w, h, l] of volumes) {
    const scale = Math.min(w, h, l)
    const falloff = 1 + blend / scale
    const axes = [w, h, l].map((r, k) => {
      const origin = [x, y, z][k]
      const values = []
      for (let i = 0; i < resolution; i++) {
        const d =
          (center.getComponent(k) +
            half.getComponent(k) * ((2 * i) / resolution - 1) -
            origin) /
          r
        if (Math.abs(d) < falloff) values.push({ i, d: d * d })
      }
      return values
    })
    for (const Z of axes[2])
      for (const Y of axes[1]) {
        const offset = (Z.i * resolution + Y.i) * resolution
        for (const X of axes[0]) {
          const i = offset + X.i
          const d = scale * (1 - Math.sqrt(X.d + Y.d + Z.d))
          const t = Math.max(0, 1 - Math.abs(field[i] - d) / blend)
          field[i] = Math.max(field[i], d) + blend * t * t * 0.25
        }
      }
  }
  surface.update()
  const geometry = new T.BufferGeometry()
  const positions = surface.geometry.attributes.position.array
  const normals = surface.geometry.attributes.normal.array
  const pos = [],
    uv = [],
    nor = [],
    colors = [],
    indices = [],
    ids = new Map()
  const n = new T.Vector3()
  for (let i = 0; i < surface.count * 3; i += 3) {
    const u = positions[i],
      v = positions[i + 1],
      w = positions[i + 2]
    const key =
      (Math.round((w + 1) * 1e5) * 2e5 + Math.round((v + 1) * 1e5)) * 2e5 +
      Math.round((u + 1) * 1e5)
    if (ids.has(key)) {
      indices.push(ids.get(key))
      continue
    }
    ids.set(key, pos.length / 3)
    indices.push(pos.length / 3)
    n.fromArray(normals, i).divide(half).normalize()
    const x = u * half.x + center.x,
      y = v * half.y + center.y,
      z = w * half.z + center.z
    pos.push(x, y, z)
    nor.push(...n)
    // Oblique mapping avoids a UV seam along the flank.
    uv.push((x * 0.47 + z * 0.58) / half.z, (y * 0.71 - z * 0.18) / half.y)
    const shade =
      0.66 + 0.24 * v + 0.16 * n.y + 0.025 * Math.cos(21 * z + 4 * x)
    colors.push(shade, shade * 0.97, shade * 0.93)
  }
  for (const [name, array, size] of [
    ['position', pos, 3],
    ['normal', nor, 3],
    ['color', colors, 3],
    ['uv', uv, 2],
  ])
    geometry.setAttribute(name, new T.Float32BufferAttribute(array, size))
  geometry.setIndex(indices)
  surface.geometry.dispose()
  meshes.set(id, geometry)
  return geometry
}
