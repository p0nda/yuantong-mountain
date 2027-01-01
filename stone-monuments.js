import * as T from 'three'
import { height } from './park.js'
import { MONUMENTS } from './park-data.js'

const V = T.Vector3,
  sides = [-1, 1],
  pi = Math.PI
const pale = 0xd2cfc0,
  stone = 0xb0aa9b,
  edge = 0x8c877d,
  shadow = 0x726e66
const yaw = (a) => new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), a)

// Use metre-space coordinates on each dominant face. Instanced mouldings
// share the sampler without stretching a crack along the whole lintel.
export function dressedStone() {
  const tex = new T.TextureLoader().load(
    import.meta.env.BASE_URL + 'karst/cracked_concrete_wall_diff_1k.jpg',
  )
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.96 })
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <uv_vertex>',
      `
    #include <uv_vertex>
    vec3 p=position;
    vec3 n=normal;
    #ifdef USE_INSTANCING
      p=(instanceMatrix*vec4(position,1.)).xyz;
      n=normalize(mat3(instanceMatrix)*normal);
    #endif
    vec3 w=abs(n);
    vMapUv=(w.y>max(w.x,w.z)?p.xz:(w.x>w.z?p.zy:p.xy))*.38;
    `,
    )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec3 variation=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=mix(vec3(.99),variation*1.55,.61);
    `,
    )
  }
  return mat
}

// Drape the paving over the existing grade. The lines follow the
// monument, while the world-space height is shared with adjacent paths.
function terrace(parent, mat, width, from, to) {
  const base = new T.PlaneGeometry(width, to - from, 24, 24).rotateX(-pi / 2)
  const { position, uv } = base.attributes
  const point = new V()
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i),
      v = position.getZ(i) + (from + to) / 2
    point.set(u, 0, v).applyQuaternion(parent.quaternion).add(parent.position)
    position.setXYZ(
      i,
      u,
      height(point.x, point.z) - parent.position.y + 0.061,
      v,
    )
    uv.setXY(i, u / 4, -v / 4)
  }
  base.computeVertexNormals()
  const floor = new T.Mesh(base, mat)
  floor.receiveShadow = true
  parent.add(floor)
}

function sideLanding(b, sign) {
  for (const face of sides) {
    const x = sign * 3.43,
      z = face * 2.05
    b.box(edge, x, -0.77, z, 3.65, 1.43, 0.94)
    b.box(pale, x, 0.007, z, 3.67, 0.13, 1)
  }
}

// Four uprights and three flat, stone lintels. The animals and the
// pierced cloud patterns approximate the relief visible in the 2024 photos.
export function stoneArch(parent, parts, mat, paving, arch) {
  const b = parts(parent, mat)
  terrace(parent, paving, 3.23, -12, 12)
  // Flanking landings at the ends of the side bays, separated by the
  // narrow centre walk seen in the west arch photographs.
  if (arch.label !== '南牌坊') {
    for (const sign of sides) {
      sideLanding(b, sign)
    }
  }
  const shaft = new T.BoxGeometry()
  for (const sign of sides)
    for (const offset of [1.88, 4.58]) {
      const inner = offset < 3,
        x = sign * offset,
        h = inner ? 6.24 : 5.45
      b.piece(shaft, stone, x, h / 2 - 0.44, 0, 0.46, h + 0.88, 0.56)
      for (const [y, w, d, t, c] of [
        [0.05, 0.86, 2.24, 0.42, edge],
        [0.4, 0.74, 2.06, 0.55, stone],
        [0.72, 0.85, 2.16, 0.11, pale],
        [0.86, 0.78, 2.08, 0.16, stone],
        [1, 0.88, 2.21, 0.12, pale],
      ]) {
        b.box(c, x, y, 0, w, t, d)
      }
      for (const face of sides) {
        const z = face * 0.67
        if (inner) {
          b.sphere(stone, x, 1.43, z, 0.34, 0.42, 0.46)
          b.sphere(pale, x, 1.82, face * 0.77, 0.29, 0.32, 0.3)
          b.sphere(stone, x, 1.72, face * 1.004, 0.22, 0.13, 0.16)
          for (const k of sides) {
            b.sphere(edge, x + k * 0.237, 2, face * 0.77, 0.085, 0.11, 0.11)
            b.sphere(
              pale,
              x + k * 0.182,
              1.25,
              face * 0.91,
              0.109,
              0.206,
              0.144,
            )
            b.sphere(
              shadow,
              x + k * 0.14,
              1.85,
              face * 1.02,
              0.032,
              0.04,
              0.024,
            )
          }
        } else {
          b.box(stone, x, 1.28, z, 0.52, 0.46, 0.78)
          for (const k of sides)
            b.sphere(pale, x + k * 0.11, 1.55, z, 0.155, 0.29, 0.28)
        }
        b.box(edge, x, 3.21, face * 0.284, 0.264, 1.69, 0.016)
        b.box(stone, x, 3.21, face * 0.298, 0.227, 1.624, 0.018)
      }
    }
  for (const i of [-1, 0, 1]) {
    const x = i * 3.23,
      w = i === 0 ? 3.76 : 2.7,
      h = i === 0 ? 6.32 : 5.52
    b.box(stone, x, h - 0.88, 0, w, 1.48, 0.39)
    b.box(shadow, x, h - 0.865, 0, w - 0.58, 0.78, 0.42)
    b.box(edge, x, h - 0.86, 0, w - 0.72, 0.682, 0.453)
    for (const [dh, extend, depth, t, c] of [
      [-1.57, 0.14, 0.56, 0.24, stone],
      [-1.42, 0.04, 0.49, 0.062, pale],
      [-0.34, 0.14, 0.59, 0.22, stone],
      [-0.15, 0.4, 0.69, 0.13, edge],
      [0, 0.78, 0.85, 0.18, pale],
    ]) {
      b.box(c, x, h + dh, 0, w + extend, t, depth)
    }
    for (const side of sides) {
      b.box(pale, x + side * (w * 0.5 - 0.38), h - 0.87, 0, 0.082, 0.91, 0.49)
      for (let k = 0; k < 7; k++) {
        const u = (k + 0.5) / 7,
          dx = (w * 0.5 - 0.18) * u
        const y = h - 1.71 - 0.153 * Math.sin(u * pi) - 0.08 * u
        b.sphere(stone, x + side * dx, y, 0, 0.135, 0.1, 0.162)
        b.beam(
          pale,
          0.048,
          new V(x + side * dx, y, 0),
          new V(x + side * (dx + 0.1), h - 1.675, 0),
        )
      }
      for (let k = 0; k < 5; k++) {
        const sx = x + side * (0.13 + 0.135 * k)
        b.sphere(
          stone,
          sx,
          h - 0.9 + 0.1 * Math.sin(k * 1.22),
          0,
          0.1,
          0.09,
          0.26,
        )
      }
    }
  }
  // Stone landing, keyed into the hill on the downhill side.
  b.box(edge, 0, -0.66, 0, 10.5, 1.24, 3.15)
  b.box(stone, 0, 0.05, 0, 10.6, 0.12, 3.26)
  if (arch.label === '南牌坊') {
    for (let k = 0; k < 8; k++)
      b.box(
        k % 2 ? stone : pale,
        0,
        -0.14 - k * 0.087,
        -1.83 - 0.42 * k,
        3.54,
        0.43,
        0.432,
      )
  }
  b.finish()
}

function tablet(parent) {
  const canvas = document.createElement('canvas')
  canvas.width = 224
  canvas.height = 1152
  const c = canvas.getContext('2d')
  c.fillStyle = '#363631'
  c.fillRect(0, 0, 224, 1152)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '118px "Noto Serif CJK SC",serif'
  c.shadowColor = '#140f0e'
  c.shadowOffsetY = 4
  c.fillStyle = '#c49b56'
  Array.from('會澤唐公蓂賡墓').forEach((t, i) =>
    c.fillText(t, 112, 120 + i * 151),
  )
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const sign = new T.Mesh(
    new T.PlaneGeometry(0.87, 2.3),
    new T.MeshStandardMaterial({ map, roughness: 0.82 }),
  )
  sign.position.set(0, 2.79, 4.216)
  parent.add(sign)
}

// The mapped circle locates the burial mound. Its tall retaining wall is
// interrupted by a stepped colonnade on the plaza side, not a freestanding
// plaque on a hemisphere. Front elevation proportions follow the 2024 view.
export function tangTomb(parent, parts, mat, paving) {
  terrace(parent, paving, 20, 5.9, 16.8)
  const b = parts(parent, mat),
    r = MONUMENTS.tomb.radius
  const arc = (radius, y, h, c) => {
    const start = Math.acos(3.28 / radius)
    const wall = new T.CylinderGeometry(
      radius,
      radius,
      h,
      88,
      1,
      true,
      start,
      2 * pi - 2 * start,
    )
    b.piece(wall, c, 0, y, 0, 1, 1, 1)
  }
  arc(r, 1.62, 4.66, stone)
  for (const [y, thick, c] of [
    [0.3, 0.38, edge],
    [3.81, 0.18, edge],
    [3.99, 0.17, pale],
  ])
    arc(r + 0.09, y, thick, c)
  // Cut the top horizontally at the chord to leave room for the façade.
  const cap = new T.Shape()
  for (let i = 0; i <= 88; i++) {
    const a =
      Math.acos(3.28 / r) + ((2 * pi - 2 * Math.acos(3.28 / r)) * i) / 88
    const x = r * Math.sin(a),
      y = -r * Math.cos(a)
    if (i === 0) cap.moveTo(x, y)
    else cap.lineTo(x, y)
  }
  cap.closePath()
  b.piece(
    new T.ShapeGeometry(cap),
    0x575f38,
    0,
    4.05,
    0,
    1,
    1,
    1,
    new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), -pi / 2),
  )
  b.box(stone, 0, 2.06, 3.46, 18.9, 5.42, 1.3)
  b.box(edge, 0, 0.21, 4.18, 19.14, 1.85, 4.21)
  b.box(pale, 0, 1.19, 4.18, 19.18, 0.16, 4.34)
  // Recessed central stele and memorial panels.
  for (const sign of sides) {
    for (const [x, w] of [
      [2.32, 1],
      [3.96, 0.76],
      [5.57, 1],
      [7.46, 0.74],
    ]) {
      b.box(shadow, x * sign, 2.79, 4.134, w + 0.18, 2.03, 0.05)
      b.box(0x666765, x * sign, 2.79, 4.166, w, 1.95, 0.036)
      for (const k of sides)
        b.box(
          stone,
          x * sign + k * (w * 0.5 + 0.11),
          2.79,
          4.18,
          0.073,
          2.08,
          0.12,
        )
      for (const dy of [-1.035, 1.035])
        b.box(pale, x * sign, 2.79 + dy, 4.181, w + 0.36, 0.071, 0.15)
    }
    b.box(stone, sign * 0.883, 2.86, 4.21, 0.55, 2.88, 0.27)
    b.box(edge, sign * 0.53, 2.82, 4.24, 0.154, 2.59, 0.32)
  }
  b.box(shadow, 0, 2.8, 4.145, 1.14, 2.59, 0.104)
  tablet(parent)
  const column = new T.CylinderGeometry(1, 1, 1, 20)
  for (const sign of sides) {
    for (const [x, z, h] of [
      [1.32, 5.89, 5.8],
      [1.97, 5.22, 5.46],
      [3.28, 5.22, 5.46],
      [4.69, 4.91, 5.16],
      [6.22, 4.91, 5.16],
      [7.14, 5.4, 5.31],
      [8.79, 5.4, 5.31],
    ]) {
      const a = sign * x,
        foot = 1.23,
        top = h - 0.7
      b.box(edge, a, 1.42, z, 0.63, 0.4, 0.64)
      b.piece(column, pale, a, (foot + top) / 2, z, 0.191, top - foot, 0.191)
      for (let j = 0; j < 12; j++) {
        const q = (2 * pi * j) / 12
        b.piece(
          column,
          stone,
          a + 0.183 * Math.cos(q),
          (foot + top) / 2,
          z + 0.183 * Math.sin(q),
          0.017,
          top - foot - 0.84,
          0.017,
        )
      }
      for (const [dy, rr, t, c] of [
        [1.64, 0.28, 0.12, pale],
        [1.75, 0.232, 0.07, stone],
        [top - 0.22, 0.229, 0.105, edge],
        [top - 0.125, 0.271, 0.118, pale],
      ]) {
        b.piece(column, c, a, dy, z, rr, t, rr)
      }
      for (const k of sides)
        b.sphere(
          stone,
          a + k * 0.201,
          top - 0.135,
          z + 0.174,
          0.092,
          0.099,
          0.087,
        )
      b.box(pale, a, top - 0.022, z, 0.63, 0.16, 0.63)
    }
  }
  for (const [x, w, z, h] of [
    [0, 3.22, 6.24, 5.8],
    [2.56, 1.96, 5.64, 5.46],
    [5.14, 3.22, 5.31, 5.16],
    [7.99, 2.49, 5.83, 5.31],
  ]) {
    for (const sign of x === 0 ? [1] : sides) {
      for (const [dh, t, d, c] of [
        [-0.63, 0.2, 0.08, pale],
        [-0.436, 0.233, 0, edge],
        [-0.28, 0.11, 0.1, stone],
        [-0.18, 0.09, 0.14, edge],
        [-0.066, 0.132, 0.21, pale],
      ]) {
        b.box(c, x * sign, h + dh, (3 + z + d) / 2, w + d, t, z - 3 + d)
      }
    }
  }
  // A bowed central balustrade with open slots and capped returns.
  const postCount = 48
  const rail = (x) => 6.31 + 1.31 * Math.sqrt(Math.max(0, 1 - (x / 5.19) ** 2))
  for (let i = 0; i < postCount; i++) {
    const x = -9.6 + i * 0.4,
      z = rail(x),
      dz = rail(x + 0.4) - z
    const q = yaw(-Math.atan2(dz, 0.4)),
      w = Math.hypot(dz, 0.4) + 0.021
    b.box(stone, x, 1.11, z, 0.175, 0.84, 0.215, q)
    for (const [y, h, d, c] of [
      [0.045, 1.28, 0.53, stone],
      [0.42, 0.125, 0.62, edge],
      [0.637, 0.185, 0.71, pale],
      [1.49, 0.12, 0.31, edge],
      [1.59, 0.088, 0.37, pale],
    ]) {
      b.box(c, x + 0.2, y, z + dz * 0.5, w, h, d, q)
    }
  }
  b.finish()
}
