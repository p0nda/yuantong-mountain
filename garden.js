import * as T from 'three'
import { height } from './park.js'
const V = T.Vector3,
  pi = Math.PI
// Perennial planting along the flowering avenue. Petals and grass blades
// share a mesh per patch so we can vary density without one draw per plant.
export function borderPlanting(scene, route, wind, clear) {
  const patches = []
  let seed = 193
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const length = route.getLength()
  const mat = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  })
  mat.onBeforeCompile = (s) => {
    s.uniforms.wind = wind
    s.vertexShader =
      'uniform float wind;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    transformed.z+=.012*sin(wind*2.+position.x*.81+position.z*1.4)*color.g;
  `,
      )
  }
  for (let tile = 0; tile * 24 < length; tile++) {
    const verts = [],
      colors = [],
      idx = []
    function blade(x, y, z, a, width, h, r, shade, tip) {
      const i = verts.length / 3
      const co = Math.cos(a),
        si = Math.sin(a)
      for (const [w, d, t, col] of [
        [0, 0, 0, shade],
        [-1, 0.47, 0.68, tip],
        [1, 0.47, 0.68, tip],
        [0, 1, 1, tip],
      ]) {
        verts.push(
          x + w * width * co + d * r * si,
          y + t * h,
          z - w * width * si + d * r * co,
        )
        colors.push(...col)
      }
      idx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
    }
    for (let m = tile * 24; m < Math.min(length, (tile + 1) * 24); m += 0.19) {
      const t = m / length
      const centre = route.getPointAt(t),
        dir = route.getTangentAt(t)
      for (const side of [-1, 1]) {
        const d = side * (2.72 + rand() * 0.45),
          x = centre.x + d * dir.z,
          z = centre.z - d * dir.x
        if (clear(x, z) || isBench(Math.round(m), side)) continue
        const y = height(x, z) - 0.03
        const base = new T.Color(0x172711),
          green = new T.Color(0x94aa44).multiplyScalar(0.65 + rand() * 0.87)
        const h = 0.31 + rand() * 0.29
        for (let j = 0; j < 15; j++) {
          blade(
            x,
            y,
            z,
            j * 2.4 + m,
            0.018 + rand() * 0.013,
            h * (0.42 + rand() * 0.62),
            0.12 + rand() * 0.19,
            base,
            green,
          )
        }
        if (Math.sin(m * 0.51 + side) > 0.12) {
          for (let j = 0; j < 4; j++) {
            const X = x + (rand() - 0.5) * 0.3,
              Z = z + (rand() - 0.5) * 0.31,
              Y = y + h * 0.75 + rand() * 0.16
            const flower = new T.Color(
              Math.sin(m * 0.67) > 0 ? 0xffab95 : 0xfff5e1,
            ).multiplyScalar(0.84 + rand() * 0.56)
            blade(X, y, Z, 1, 0.007, Y - y, 0, base, green)
            for (let k = 0; k < 6; k++)
              blade(
                X,
                Y,
                Z,
                k * 1.047,
                0.024,
                0.025 + rand() * 0.028,
                0.05,
                new T.Color(0xd47936),
                flower,
              )
          }
        }
      }
    }
    if (!verts.length) continue
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    const plants = new T.Mesh(geo, mat)
    plants.receiveShadow = true
    scene.add(plants)
    patches.push(plants)
  }
  return (p) => {
    for (const patch of patches)
      patch.visible = patch.geometry.boundingSphere.center.distanceTo(p) < 39
  }
}
export const benchSite = (j, side) => j % 56 === (side === 1 ? 9 : 37)
export const isBench = (j, side) =>
  [-1, 0, 1].some((k) => benchSite(j + k, side))
export function bench(add, p, angle, side) {
  const q = new T.Quaternion().setFromAxisAngle(
    new V(0, 1, 0),
    angle + (side === 1 ? 0 : Math.PI),
  )
  const y = height(p.x, p.z)
  function piece(color, x, h, z, w, H, d, tilt = 0) {
    const v = new V(x, h, z).applyQuaternion(q).add(new V(p.x, y, p.z))
    add(
      'box',
      color,
      ...v,
      w,
      H,
      d,
      q
        .clone()
        .multiply(new T.Quaternion().setFromAxisAngle(new V(0, 0, 1), tilt)),
    )
  }
  const steel = 0x293735
  piece(0x9e9789, 0, 0, 0, 0.9, 0.2, 2.45)
  for (const s of [-1, 1]) {
    for (const k of [-1, 1])
      piece(steel, k * 0.185, 0.275, s * 0.731, 0.064, 0.38, 0.066, -k * 0.13)
    piece(steel, 0, 0.457, s * 0.731, 0.57, 0.064, 0.081)
    piece(steel, 0.283, 0.745, s * 0.731, 0.062, 0.639, 0.069, -0.193)
    piece(steel, 0, 0.708, s * 0.864, 0.5, 0.043, 0.052)
    piece(steel, -0.2, 0.608, s * 0.864, 0.043, 0.22, 0.052)
  }
  const plank = [0x936044, 0x824c32, 0xab724d, 0x9c5f3d]
  for (let i = 0; i < 5; i++)
    piece(plank[i % 4], i * 0.104 - 0.21, 0.515, 0, 0.094, 0.052, 1.86)
  for (let i = 0; i < 3; i++)
    piece(
      plank[i],
      0.208 + 0.023 * i,
      0.739 + i * 0.112,
      0,
      0.052,
      0.103,
      1.86,
      -0.193,
    )
}

// Match the terrain along the access paths and stop just below the main walk.
export function approach(scene, s, stone, add) {
  const [x, z] = s.look,
    dx = x - s.x,
    dz = z - s.z,
    L = Math.hypot(dx, dz)
  const v = new V(dx / L, 0, dz / L),
    w = new V(-v.z, 0, v.x)
  const wheel = s.id === 'wheel'
  const geo = new T.PlaneGeometry(1, 1, 12, 32)
  const { position: p, uv } = geo.attributes
  for (let i = 0; i < p.count; i++) {
    const t = uv.getY(i),
      u = uv.getX(i),
      span = wheel ? 4.3 + 13 * T.MathUtils.smoothstep(t, 0.65, 0.97) : 5.1
    const d = t * (L + (wheel ? 4 : 0))
    const pt = new V(s.x, 0, s.z)
      .addScaledVector(v, d)
      .addScaledVector(w, (u - 0.5) * span)
    p.setXYZ(i, pt.x, height(pt.x, pt.z) + 0.056, pt.z)
    uv.setXY(i, ((u - 0.5) * span) / 5.1 + 0.5, d / 4)
  }
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, stone)
  mesh.receiveShadow = true
  scene.add(mesh)
  if (!wheel) return
  const angle = Math.atan2(v.x, v.z)
  for (const side of [-1, 1]) {
    for (let i = 5; i <= 17; i += 2) {
      const pt = new V(s.x, 0, s.z)
        .addScaledVector(v, i)
        .addScaledVector(w, side * 2.32)
      const h = height(pt.x, pt.z)
      add('pole', 0x38473c, pt.x, h + 0.47, pt.z, 0.055, 0.94, 0.055)
      if (i === 17) continue
      const y = height(pt.x + v.x, pt.z + v.z)
      for (const j of [0.48, 0.9])
        add(
          'box',
          0x62766e,
          pt.x + v.x,
          y + j,
          pt.z + v.z,
          0.05,
          0.047,
          2.04,
          angle,
        )
    }
  }
}
