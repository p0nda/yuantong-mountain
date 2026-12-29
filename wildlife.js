import { monkeyStudy } from './monkey.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sculpt } from './wildlife-sculpt.js'
import * as T from 'three'
import { grain, hide } from './materials.js'
import { height, circuit, pip } from './park.js'
import { ENCLOSURES } from './park-data.js'
const V = T.Vector3
const sphere = new T.SphereGeometry(1, 14, 10)
function put(parent, geometry, material, x, y, z) {
  const m = new T.Mesh(geometry, material)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}
function ell(parent, material, x, y, z, a, b, c, angle = 0) {
  const m = put(parent, sphere, material, x, y, z)
  m.scale.set(a, b, c)
  m.rotation.z = angle
  return m
}
function group(parent, x, y, z) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
function solid(color) {
  return new T.MeshStandardMaterial({ color, roughness: 0.91 })
}
// Sweep elliptical sections along local Z. Rings define depth, centre height,
// lateral radius and vertical radius, allowing a continuous back and muzzle.
function loft(parent, mat, rings) {
  const pts = [],
    uv = [],
    idx = [],
    n = 32
  rings.forEach(([z, y, w, h], j) => {
    for (let i = 0; i <= n; i++) {
      const a = (i * Math.PI * 2) / n,
        k = j * (n + 1) + i
      pts.push(w * Math.cos(a), y + h * Math.sin(a), z)
      uv.push(i / n, j / (rings.length - 1))
      if (i < n && j > 0) idx.push(k - n - 1, k - n, k, k, k - n, k + 1)
    }
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return put(parent, geo, mat, 0, 0, 0)
}
function tube(parent, mat, points, r) {
  return put(
    parent,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map((p) => new V(...p))),
      16,
      r,
      10,
    ),
    mat,
    0,
    0,
    0,
  )
}
const eye = new T.MeshStandardMaterial({ color: 0x171212, roughness: 0.17 }),
  ivory = solid(0xd7bd99),
  hoof = solid(0x625343)
function muscles(g, skin, name, volumes, blend, resolution) {
  const mat = skin.clone()
  mat.vertexColors = true
  return put(g, sculpt(name, mat, volumes, blend, resolution), mat, 0, 0, 0)
}
function restingRhino(g, skin) {
  const volumes = [
    [0, 0.63, -0.53, 0.857, 0.719, 1.16],
    [0, 0.724, 0.18, 0.82, 0.76, 0.91],
    [0, 0.95, 0.44, 0.568, 0.691, 0.576],
    [0, 0.94, 0.86, 0.5, 0.586, 0.406],
  ]
  for (const side of [-1, 1]) {
    volumes.push(
      [side * 0.546, 0.65, 0.39, 0.38, 0.594, 0.516],
      [side * 0.731, 0.377, 0.542, 0.238, 0.391, 0.33],
      [side * 0.731, 0.226, 0.83, 0.221, 0.262, 0.457],
      [side * 0.733, 0.174, 1.15, 0.216, 0.164, 0.246],
      [side * 0.619, 0.45, -0.94, 0.375, 0.466, 0.596],
      [side * 0.754, 0.2, -0.599, 0.23, 0.221, 0.609],
    )
    for (let i = -1; i <= 1; i++)
      ell(
        g,
        hoof,
        side * 0.734 + i * 0.121,
        0.089,
        1.312 - Math.abs(i) * 0.039,
        0.078,
        0.083,
        0.092,
      )
  }
  const back = muscles(g, skin, 'rhino', volumes, 0.102, 56)
  const head = group(g, 0, 0.907, 0.81)
  head.rotation.x = 0.429
  head.rotation.z = 0.274
  muscles(
    head,
    skin,
    'rhinoHead',
    [
      [0, 0, 0.09, 0.532, 0.596, 0.518],
      [0, 0.022, 0.453, 0.44, 0.415, 0.443],
      [0, -0.093, 0.804, 0.353, 0.348, 0.459],
      [0, -0.07, 1.018, 0.38, 0.311, 0.32],
      [0, -0.181, 1.18, 0.341, 0.197, 0.201],
      [0, 0.192, 0.935, 0.236, 0.14, 0.261],
    ],
    0.095,
    46,
  )
  for (const side of [-1, 1]) {
    const ear = group(head, side * 0.32, 0.413, 0.041)
    ear.rotation.z = -side * 0.93
    ear.rotation.x = 0.46
    const shell = loft(ear, skin, [
      [0, 0, 0.085, 0.07],
      [0.129, 0, 0.122, 0.08],
      [0.245, 0.018, 0.138, 0.059],
      [0.408, 0.081, 0.078, 0.035],
      [0.48, 0.093, 0.006, 0.005],
    ])
    shell.rotation.x = -Math.PI / 2
    ell(ear, hoof, 0, 0.224, 0.048, 0.075, 0.158, 0.038)
    ell(head, hoof, side * 0.412, 0.021, 0.608, 0.036, 0.056, 0.065)
    ell(head, eye, side * 0.436, 0.017, 0.608, 0.024, 0.022, 0.042)
    for (const d of [-1, 1])
      tube(
        head,
        skin,
        [
          [side * 0.418, 0.03, 0.56],
          [side * 0.43, d * 0.041 + 0.024, 0.61],
          [side * 0.391, 0.012, 0.692],
        ],
        0.013,
      )
    ell(head, hoof, side * 0.29, -0.042, 1.21, 0.061, 0.047, 0.061)
    ell(head, eye, side * 0.317, -0.055, 1.238, 0.033, 0.021, 0.042)
    tube(
      head,
      hoof,
      [
        [side * 0.331, -0.21, 0.92],
        [side * 0.304, -0.207, 1.253],
        [side * 0.128, -0.179, 1.361],
        [0, -0.18, 1.379],
      ],
      0.01,
    )
  }
  const hornMat = solid(0xb59a7b)
  hornMat.map = skin.map
  for (const [z, y, h, r] of [
    [0.571, 0.344, 0.223, 0.137],
    [0.971, 0.219, 0.447, 0.21],
  ]) {
    const horn = loft(head, hornMat, [
      [0, 0, r, r],
      [h * 0.24, -h * 0.025, r * 0.84, r * 0.85],
      [h * 0.71, h * 0.052, r * 0.415, r * 0.48],
      [h, h * 0.16, r * 0.177, r * 0.164],
      [h * 1.025, h * 0.17, 0.002, 0.002],
    ])
    horn.rotation.x = -Math.PI / 2
    horn.position.set(0, y, z)
  }
  return (t) => {
    back.scale.y = 1 + 0.011 * Math.sin(t * 1.52)
    head.rotation.y = 0.021 * Math.sin(t * 0.83)
  }
}
function macaque(g, skin) {
  const face = solid(0xc18a72),
    fur = solid(0xba9471)
  fur.map = skin.map
  const body = group(g, 0, 0.036, 0)
  muscles(
    body,
    skin,
    'macaque',
    [
      [0, 0.168, -0.05, 0.218, 0.204, 0.193],
      [0, 0.345, -0.02, 0.201, 0.268, 0.157],
      [0, 0.511, 0.03, 0.162, 0.181, 0.157],
      [0, 0.597, 0.057, 0.113, 0.137, 0.131],
      ...[-1, 1].flatMap((s) => [
        [s * 0.158, 0.12, 0.059, 0.107, 0.165, 0.133],
        [s * 0.193, 0.207, 0.131, 0.077, 0.096, 0.113],
      ]),
    ],
    0.039,
    33,
  )
  ell(body, fur, 0, 0.331, 0.086, 0.143, 0.253, 0.078)
  const head = group(body, 0, 0.692, 0.081)
  muscles(
    head,
    skin,
    'skull',
    [
      [0, 0, 0, 0.174, 0.183, 0.176],
      [0, 0.111, -0.041, 0.149, 0.097, 0.119],
      [-0.085, -0.036, 0.068, 0.088, 0.133, 0.073],
      [0.085, -0.036, 0.068, 0.088, 0.133, 0.073],
    ],
    0.037,
    29,
  )
  ell(head, face, 0, -0.024, 0.137, 0.127, 0.131, 0.062)
  ell(head, face, 0, -0.087, 0.182, 0.092, 0.068, 0.067)
  ell(head, hoof, 0, -0.056, 0.23, 0.042, 0.024, 0.016)
  tube(
    head,
    hoof,
    [
      [-0.06, -0.106, 0.226],
      [0, -0.109, 0.246],
      [0.06, -0.106, 0.226],
    ],
    0.004,
  )
  for (const s of [-1, 1]) {
    ell(head, face, s * 0.155, 0, 0.013, 0.041, 0.059, 0.034)
    ell(head, hoof, s * 0.059, 0.013, 0.181, 0.04, 0.033, 0.016)
    ell(head, eye, s * 0.059, 0.015, 0.191, 0.017, 0.015, 0.013)
    ell(head, skin, s * 0.059, 0.056, 0.174, 0.073, 0.025, 0.022, s * 0.129)
    ell(body, hoof, s * 0.171, 0.007, 0.176, 0.059, 0.041, 0.099)
    tube(
      body,
      skin,
      [
        [s * 0.137, 0.522, 0.026],
        [s * 0.235, 0.302, 0.066],
        [s * 0.165, 0.147, 0.271],
      ],
      0.054,
    )
    ell(body, hoof, s * 0.16, 0.137, 0.277, 0.043, 0.042, 0.061)
    for (let j = 0; j < 4; j++)
      ell(
        body,
        hoof,
        s * (0.143 + j * 0.012),
        0.095,
        0.318,
        0.006,
        0.038,
        0.011,
      )
  }
  tube(
    g,
    skin,
    [
      [0, 0.137, -0.105],
      [0.079, 0.051, -0.421],
      [0.311, -0.061, -0.532],
      [0.705, -0.27, -0.63],
    ],
    0.029,
  )
  return (t) => {
    head.rotation.y = Math.sin(t * 0.91) * 0.778
    head.rotation.x = 0.12 + 0.17 * Math.sin(t * 1.36)
    body.rotation.x = 0.045 + 0.035 * Math.cos(t)
  }
}

function elephant(g, skin) {
  const masses = [
    [0, 1.769, -0.293, 1.025, 1.132, 1.482],
    [0, 1.812, 0.649, 0.915, 1.053, 0.966],
    [0, 2.156, 1.164, 0.754, 0.826, 0.541],
  ]
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      const x = side * 0.629,
        z = end * 0.919
      masses.push(
        [x, 1.34, z, 0.414, 0.867, 0.493],
        [x, 0.677, z, 0.287, 0.601, 0.321],
        [x, 0.303, z + 0.025, 0.273, 0.338, 0.303],
        [x, 0.148, z + 0.083, 0.311, 0.191, 0.344],
      )
      for (let k = -1; k <= 1; k++)
        ell(
          g,
          hoof,
          x + k * 0.132,
          0.112,
          z + 0.38 - Math.abs(k) * 0.028,
          0.081,
          0.079,
          0.055,
        )
    }
  muscles(g, skin, 'elephant', masses, 0.161, 47)
  tube(
    g,
    skin,
    [
      [0, 2.08, -1.65],
      [0.037, 1.201, -1.747],
      [0.25, 0.709, -1.882],
    ],
    0.031,
  )
  ell(g, hoof, 0.263, 0.64, -1.883, 0.051, 0.138, 0.057)
  const head = group(g, 0, 2.062, 1.406)
  muscles(
    head,
    skin,
    'elephantHead',
    [
      [0, 0.039, 0.033, 0.743, 0.807, 0.68],
      [0, 0.109, 0.363, 0.541, 0.605, 0.432],
      [0, -0.309, 0.197, 0.51, 0.427, 0.42],
      [-0.251, 0.562, 0.114, 0.352, 0.349, 0.448],
      [0.251, 0.562, 0.114, 0.352, 0.349, 0.448],
      [0, -0.071, 0.599, 0.365, 0.402, 0.298],
    ],
    0.112,
    39,
  )
  const ears = []
  for (const s of [-1, 1]) {
    const ear = group(head, s * 0.452, 0.533, 0.042)
    ears.push(ear)
    const flap = loft(ear, skin, [
      [-0.161, -0.117, 0.134, 0.037],
      [-0.11, -0.241, 0.303, 0.074],
      [0.03, -0.35, 0.431, 0.089],
      [0.239, -0.471, 0.481, 0.101],
      [0.556, -0.406, 0.447, 0.072],
      [0.947, -0.313, 0.338, 0.051],
      [1.219, -0.248, 0.207, 0.045],
      [1.311, -0.227, 0.06, 0.026],
    ])
    flap.rotation.set(Math.PI / 2, 0, (s * Math.PI) / 2, 'XYZ')
    tube(
      head,
      skin,
      [
        [s * 0.441, 0.068, 0.642],
        [s * 0.533, 0.082, 0.541],
        [s * 0.575, 0.026, 0.466],
      ],
      0.031,
    )
    ell(head, eye, s * 0.49, 0.009, 0.579, 0.053, 0.032, 0.041)
    if (g.scale.x > 0.9) {
      const tusk = loft(head, ivory, [
        [0, 0, 0.079, 0.079],
        [0.224, -0.174, 0.067, 0.062],
        [0.479, -0.24, 0.038, 0.042],
        [0.731, -0.204, 0.004, 0.004],
      ])
      tusk.position.set(s * 0.295, -0.383, 0.51)
      tusk.rotation.x = 0.23
    }
  }
  const trunk = group(head, 0, 0.169, 0.608)
  const sections = []
  for (let k = 0; k <= 72; k++) {
    const t = k / 72,
      r = 0.294 - 0.204 * t + 0.009 * Math.sin(2.69 * k)
    sections.push([
      1.957 * t,
      -0.181 * Math.sin(t * 3.42) + 0.05 * Math.sin(t * 5.1),
      r,
      r,
    ])
  }
  const shaft = loft(trunk, skin, sections)
  shaft.rotation.x = Math.PI / 2
  tube(
    trunk,
    skin,
    [
      [0, -1.94, 0.015],
      [0, -2.039, 0.104],
      [0, -1.983, 0.277],
      [0, -1.893, 0.314],
    ],
    0.083,
  )
  return (t) => {
    head.rotation.y = 0.258 * Math.sin(t * 0.67)
    trunk.rotation.z = 0.289 * Math.sin(t * 1.092)
    trunk.rotation.x = -0.045 - 0.04 * Math.cos(t * 0.77)
    ears.forEach(
      (e, i) =>
        (e.rotation.y = (i ? 1 : -1) * (0.42 + 0.169 * Math.cos(t * 1.73))),
    )
  }
}
// The exhibit grows behind the animals. Keep the visitor side clear of the
// paved route even at the tight turns, based on the actual route samples.
export function boundary(s, r) {
  const [x, z] = s.look
  const road = new T.CatmullRomCurve3(
    circuit.map(([u, v]) => new V(u, 0, v)),
    true,
  )
  const points = road
    .getSpacedPoints(Math.ceil(road.getLength() * 2))
    .filter((p) => Math.hypot(p.x - x, p.z - z) < r * 1.8 + 5)
  const direction = Math.atan2(s.x - x, s.z - z)
  const edge = []
  for (let i = 0; i < 96; i++) {
    const a = (i * Math.PI) / 48
    const u = Math.sin(a),
      v = Math.cos(a)
    const front = Math.cos(a - direction)
    let reach =
      r *
      (1.14 - 0.12 * front + 0.062 * Math.cos(3 * a) + 0.036 * Math.sin(5 * a))
    for (const p of points) {
      const along = (p.x - x) * u + (p.z - z) * v
      const across = (p.x - x) * v - (p.z - z) * u
      if (along > 0 && Math.abs(across) < 3.24)
        reach = Math.min(reach, along - Math.sqrt(3.24 ** 2 - across ** 2))
    }
    edge.push(reach)
  }
  return (a) => {
    const k = ((a * 48) / Math.PI + 96) % 96
    const i = Math.floor(k)
    return T.MathUtils.lerp(edge[i], edge[(i + 1) % 96], k - i)
  }
}

function outcrop(parent, mat, x, y, z, width, h, depth, seed) {
  const geo = new T.IcosahedronGeometry(1, 6)
  const p = geo.attributes.position
  const colors = []
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i),
      b = p.getY(i),
      c = p.getZ(i)
    const m =
      1 +
      0.115 * Math.sin(a * 7 + seed + 2 * b) * Math.cos(5 * c - b * 3) +
      0.054 * Math.cos(seed + 13 * b + 3 * a)
    const raised = b > 0 ? Math.min(1, b * m * 1.24) : b
    p.setXYZ(i, a * m * width, raised * h, c * m * depth)
    const light =
      0.72 +
      0.26 * raised +
      0.17 * Math.sin(seed + 7 * a + 4 * c) * Math.sin(raised * 9 + 2 * a)
    colors.push(light, light, light)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return put(parent, geo, mat, x, y, z)
}

function giraffeHide() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#d9ad65'
  ctx.fillRect(0, 0, 256, 256)
  ctx.fillStyle = '#8b532b'
  let s = 421
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 65; i++) {
    ctx.beginPath()
    ctx.ellipse(
      r() * 256,
      r() * 256,
      9 + r() * 14,
      7 + r() * 11,
      r() * Math.PI,
      0,
      Math.PI * 2,
    )
    ctx.fill()
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}

function giraffe(g, mat) {
  const body = group(g, 0, 0, 0)
  // Long slender legs
  for (const sx of [-0.32, 0.32])
    for (const sz of [-0.68, 0.68]) {
      const leg = put(
        body,
        new T.CylinderGeometry(0.08, 0.06, 1.85, 8),
        mat,
        sx,
        0.92,
        sz,
      )
      leg.castShadow = true
      ell(body, hoof, sx, 0.05, sz + 0.02, 0.09, 0.06, 0.11)
    }
  // Sloped torso (higher at shoulders)
  const torso = ell(body, mat, 0, 1.92, 0.02, 0.48, 0.56, 0.98)
  torso.rotation.x = -0.22
  // Tail
  tube(
    body,
    mat,
    [
      [0, 1.95, -0.9],
      [0, 1.4, -1.02],
      [0.04, 0.95, -1.05],
    ],
    0.03,
  )
  // Animated long neck & head
  const neckPivot = group(body, 0, 2.25, 0.65)
  const neck = loft(neckPivot, mat, [
    [0, 0, 0.25, 0.28],
    [0.85, 0.0, 0.19, 0.22],
    [1.75, 0.0, 0.15, 0.17],
    [2.35, 0.0, 0.13, 0.14],
  ])
  neck.rotation.x = -Math.PI * 0.5 + 0.3
  const head = group(neckPivot, 0, 2.25, 0.68)
  ell(head, mat, 0, 0.05, 0.16, 0.15, 0.16, 0.34)
  for (const s of [-1, 1]) {
    ell(head, hoof, s * 0.07, 0.28, -0.02, 0.035, 0.14, 0.035) // ossicones
    ell(head, mat, s * 0.2, 0.12, -0.08, 0.14, 0.06, 0.07, s * 0.4) // ears
    ell(head, eye, s * 0.13, 0.09, 0.18, 0.025, 0.025, 0.025)
  }
  return (t) => {
    neckPivot.rotation.x = 0.06 + 0.1 * Math.sin(t * 0.55)
    head.rotation.y = 0.22 * Math.sin(t * 0.8)
  }
}

function bigCat(g, color, isTiger = false) {
  const fur = solid(color)
  const body = group(g, 0, 0, 0)
  for (const sx of [-0.28, 0.28])
    for (const sz of [-0.58, 0.52]) {
      put(body, new T.CylinderGeometry(0.11, 0.085, 0.72, 8), fur, sx, 0.36, sz)
      ell(body, fur, sx, 0.06, sz + 0.05, 0.1, 0.06, 0.13)
    }
  ell(body, fur, 0, 0.76, -0.03, 0.36, 0.34, 0.88)
  if (!isTiger) {
    // Lion mane
    ell(body, solid(0x6e4a27), 0, 0.92, 0.78, 0.4, 0.42, 0.36)
  }
  const head = group(body, 0, 0.92, 0.92)
  ell(head, fur, 0, 0, 0.08, 0.24, 0.21, 0.27)
  ell(head, fur, 0, -0.05, 0.29, 0.14, 0.11, 0.14)
  for (const s of [-1, 1]) {
    ell(head, fur, s * 0.17, 0.19, -0.02, 0.06, 0.07, 0.04)
    ell(head, eye, s * 0.11, 0.05, 0.24, 0.025, 0.025, 0.02)
  }
  tube(
    body,
    fur,
    [
      [0, 0.8, -0.82],
      [0.12, 0.65, -1.25],
      [0.24, 0.5, -1.52],
    ],
    0.045,
  )
  return (t) => {
    head.rotation.y = 0.25 * Math.sin(t * 0.7)
    body.position.y = 0.015 * Math.sin(t * 1.4)
  }
}

function polyCenter(pts) {
  return [
    pts.reduce((s, p) => s + p[0], 0) / pts.length,
    pts.reduce((s, p) => s + p[1], 0) / pts.length,
  ]
}

// Build terrain-conforming clipped grid draped over DEM height() so grass never
// pokes through large sloped yards (e.g. Elephant Main 70.6 x 61.9 m).
function buildPolyFloor(parent, pts, mat, yOffset = 0.08, repeat = 10) {
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity
  for (const [x, z] of pts) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  const step = 3.0
  const nx = Math.max(2, Math.ceil((maxX - minX) / step))
  const nz = Math.max(2, Math.ceil((maxZ - minZ) / step))
  const pos = [],
    uv = [],
    idx = []
  const dx = (maxX - minX) / nx,
    dz = (maxZ - minZ) / nz
  for (let j = 0; j <= nz; j++) {
    const z = minZ + j * dz
    for (let i = 0; i <= nx; i++) {
      const x = minX + i * dx
      pos.push(x, height(x, z) + yOffset, z)
      uv.push(x / repeat, z / repeat)
    }
  }
  const row = nx + 1
  for (let j = 0; j < nz; j++) {
    const z0 = minZ + j * dz,
      z1 = z0 + dz,
      cz = z0 + dz * 0.5
    for (let i = 0; i < nx; i++) {
      const x0 = minX + i * dx,
        x1 = x0 + dx,
        cx = x0 + dx * 0.5
      if (
        !pip(cx, cz, pts) ||
        !(pip(x0, z0, pts) || pip(x1, z0, pts) || pip(x0, z1, pts) || pip(x1, z1, pts)) ||
        !(pip(x0, z0, pts) && pip(x1, z0, pts) && pip(x0, z1, pts) && pip(x1, z1, pts))
      )
        continue
      const a = j * row + i,
        b = a + 1,
        c = a + row,
        d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  mat.polygonOffset = true
  mat.polygonOffsetFactor = -1
  return put(parent, geo, mat, 0, 0, 0)
}

// Build realistic fence / retaining curb following exact OSM polygon vertices.
function buildPolyFence(parent, pts, { curbMat, railMat, curbH = 0.55, fenceH = 1.25, rails = 2, spacing = 3.2 }) {
  const curbParts = []
  const railParts = []
  const postGeo = new T.CylinderGeometry(0.08, 0.1, fenceH + 0.16, 8)
  const up = new V(0, 1, 0)
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i],
      [bx, bz] = pts[(i + 1) % pts.length]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 0.2) continue
    const steps = Math.max(1, Math.round(len / spacing))
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps,
        t1 = (k + 1) / steps
      const x0 = ax + (bx - ax) * t0,
        z0 = az + (bz - az) * t0
      const x1 = ax + (bx - ax) * t1,
        z1 = az + (bz - az) * t1
      const y0 = height(x0, z0),
        y1 = height(x1, z1)
      const segLen = Math.hypot(x1 - x0, z1 - z0)
      // Low stone curb segment
      const curb = new T.BoxGeometry(segLen + 0.12, curbH + 0.5, 0.28)
      curb.rotateY(-Math.atan2(z1 - z0, x1 - x0))
      curb.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5 + curbH * 0.5 - 0.22, (z0 + z1) * 0.5)
      curbParts.push(curb)
      // Fence post
      const pg = postGeo.clone()
      pg.translate(x0, y0 + fenceH * 0.5, z0)
      railParts.push(pg)
      // Horizontal rails
      for (let r = 0; r < rails; r++) {
        const rh = fenceH - r * 0.34
        const A = new V(x0, y0 + rh, z0),
          B = new V(x1, y1 + rh, z1)
        const dir = B.clone().sub(A)
        const rg = new T.CylinderGeometry(0.055, 0.055, dir.length() + 0.04, 7)
        const q = new T.Quaternion().setFromUnitVectors(up, dir.normalize())
        rg.applyQuaternion(q)
        const mid = A.clone().lerp(B, 0.5)
        rg.translate(mid.x, mid.y, mid.z)
        railParts.push(rg)
      }
    }
  }
  if (curbParts.length) {
    put(parent, mergeGeometries(curbParts), curbMat, 0, 0, 0)
    curbParts.forEach((g) => g.dispose())
  }
  if (railParts.length) {
    put(parent, mergeGeometries(railParts), railMat, 0, 0, 0)
    railParts.forEach((g) => g.dispose())
  }
}

export function buildAllHabitats(scene) {
  const animations = []
  // 1. Monkey Hill (exact OSM double contours way/1137593421 & way/1254790749)
  animations.push(monkeyStudy(scene, null, macaque))

  const sand = grain('sand')
  sand.repeat.set(3, 3)
  const wood = grain('bark')
  const sandMat = new T.MeshStandardMaterial({
    map: sand,
    bumpMap: sand,
    bumpScale: 0.04,
    color: 0xcab092,
    roughness: 0.94,
  })
  const soilMat = new T.MeshStandardMaterial({
    map: sand,
    color: 0xa28c72,
    roughness: 0.96,
  })
  const stoneCurb = new T.MeshStandardMaterial({
    map: sand,
    color: 0xa59a8e,
    roughness: 0.92,
  })
  const logMat = new T.MeshStandardMaterial({
    color: 0xcbb08e,
    map: wood,
    bumpMap: wood,
    bumpScale: 0.036,
    roughness: 0.9,
  })
  const steelMat = new T.MeshStandardMaterial({
    color: 0x323f3c,
    metalness: 0.45,
    roughness: 0.55,
  })
  const boulderMat = new T.MeshStandardMaterial({
    color: 0xb1b0a8,
    map: sand,
    bumpMap: sand,
    bumpScale: 0.075,
    vertexColors: true,
    roughness: 0.94,
  })

  // 2. Elephant House Main (way/1137593406, 3,237 m2) & West Yard (way/1137593405, 470 m2)
  const eleGroup = group(scene, 0, 0, 0)
  const eleSkin = solid(0xa8a39f)
  eleSkin.map = eleSkin.bumpMap = hide(false)
  eleSkin.bumpScale = 0.045
  buildPolyFloor(eleGroup, ENCLOSURES.elephant_main.pts, sandMat, 0.06, 12)
  buildPolyFence(eleGroup, ENCLOSURES.elephant_main.pts, {
    curbMat: stoneCurb,
    railMat: steelMat,
    curbH: 0.72,
    fenceH: 1.38,
    rails: 3,
    spacing: 3.4,
  })
  // Terrain-conforming stone-rimmed bathing basin inside main elephant yard
  const [ecX, ecZ] = polyCenter(ENCLOSURES.elephant_main.pts)
  const pxPool = ecX - 11,
    pzPool = ecZ + 3
  const pyPool = height(pxPool, pzPool)
  const poolFloor = put(
    eleGroup,
    new T.CircleGeometry(5.8, 22).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({ color: 0x456160, roughness: 0.14, metalness: 0.12 }),
    pxPool,
    pyPool + 0.12,
    pzPool,
  )
  poolFloor.castShadow = false
  const rimPts = []
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI * 2) / 18
    const bx = pxPool + Math.cos(a) * 5.9,
      bz = pzPool + Math.sin(a) * 5.9
    const rk = new T.DodecahedronGeometry(0.65, 1)
    rk.scale(1.3, 0.55, 1.0)
    rk.translate(bx, height(bx, bz) + 0.08, bz)
    rimPts.push(rk)
  }
  put(eleGroup, mergeGeometries(rimPts), stoneCurb, 0, 0, 0)
  rimPts.forEach((g) => g.dispose())

  // Add enrichment rocks & fallen log around back of yard
  for (let i = 0; i < 6; i++) {
    const rx = ecX - 14 + i * 5.2,
      rz = ecZ + 17 + Math.sin(i) * 3
    outcrop(eleGroup, boulderMat, rx, height(rx, rz), rz, 1.9, 1.2 + (i % 3) * 0.4, 1.5, i * 3.1)
  }
  const elePoses = [
    [ecX - 5.5, ecZ - 9.0, 0.35, 1.0],
    [ecX + 4.8, ecZ - 8.2, -0.3, 0.96],
    [ecX - 0.5, ecZ - 4.2, 0.4, 0.66], // calf
  ]
  for (const [x, z, yaw, sc] of elePoses) {
    const g = group(eleGroup, x, height(x, z) + 0.04, z)
    g.rotation.y = yaw + Math.PI // face north toward avenue viewer
    g.scale.setScalar(sc)
    const anim = elephant(g, eleSkin)
    animations.push((t) => anim(t + x * 0.1))
  }
  // Elephant west yard
  buildPolyFloor(eleGroup, ENCLOSURES.elephant_west.pts, soilMat, 0.06, 10)
  buildPolyFence(eleGroup, ENCLOSURES.elephant_west.pts, {
    curbMat: stoneCurb,
    railMat: steelMat,
    curbH: 0.68,
    fenceH: 1.32,
    rails: 3,
    spacing: 3.2,
  })
  const [ewX, ewZ] = polyCenter(ENCLOSURES.elephant_west.pts)
  const eg = group(eleGroup, ewX, height(ewX, ewZ) + 0.04, ewZ)
  eg.rotation.y = 0.6
  const ewAnim = elephant(eg, eleSkin)
  animations.push((t) => ewAnim(t + 2.4))

  // 3. Rhino Enclosure (way/1205146733, 1,316 m2) — faux-log fence matching reference photo
  const rhGroup = group(scene, 0, 0, 0)
  const rhSkin = solid(0xdec7ac)
  rhSkin.map = rhSkin.bumpMap = hide(false)
  rhSkin.bumpScale = 0.045
  buildPolyFloor(rhGroup, ENCLOSURES.rhino.pts, sandMat, 0.06, 9)
  buildPolyFence(rhGroup, ENCLOSURES.rhino.pts, {
    curbMat: stoneCurb,
    railMat: logMat,
    curbH: 0.56,
    fenceH: 1.15,
    rails: 2,
    spacing: 2.8,
  })
  const [rcX, rcZ] = polyCenter(ENCLOSURES.rhino.pts)
  // Framing boulders behind the rhinos
  for (let i = 0; i < 4; i++) {
    const rx = rcX - 10 + i * 6.5,
      rz = rcZ - 11
    outcrop(rhGroup, boulderMat, rx, height(rx, rz), rz, 1.8, 1.05 + (i % 2) * 0.4, 1.5, 11 + i)
  }
  // Resting rhino facing south toward visitor viewpoint (77.3, -49.5)
  const r1 = group(rhGroup, rcX + 0.8, height(rcX + 0.8, rcZ + 6.5) + 0.04, rcZ + 6.5)
  r1.rotation.y = 0.48
  const rAnim1 = restingRhino(r1, rhSkin)
  animations.push(rAnim1)
  const r2 = group(rhGroup, rcX - 7.5, height(rcX - 7.5, rcZ + 1.5) + 0.04, rcZ + 1.5)
  r2.rotation.y = 1.95
  r2.scale.setScalar(0.92)
  const rAnim2 = restingRhino(r2, rhSkin)
  animations.push((t) => rAnim2(t + 3.1))

  // 4. Giraffe Enclosure (way/1152830551, 1,307 m2)
  const gfGroup = group(scene, 0, 0, 0)
  const gfMat = new T.MeshStandardMaterial({
    map: giraffeHide(),
    roughness: 0.85,
  })
  buildPolyFloor(gfGroup, ENCLOSURES.giraffe.pts, soilMat, 0.06, 10)
  buildPolyFence(gfGroup, ENCLOSURES.giraffe.pts, {
    curbMat: stoneCurb,
    railMat: logMat,
    curbH: 0.65,
    fenceH: 1.55,
    rails: 3,
    spacing: 3.4,
  })
  const [gcX, gcZ] = polyCenter(ENCLOSURES.giraffe.pts)
  for (const [dx, dz, yaw, sc] of [
    [-5.5, 2.0, 0.4, 1.0],
    [2.8, -3.5, -1.2, 0.94],
    [6.5, 4.5, 2.1, 0.72],
  ]) {
    const gg = group(gfGroup, gcX + dx, height(gcX + dx, gcZ + dz) + 0.05, gcZ + dz)
    gg.rotation.y = yaw
    gg.scale.setScalar(sc)
    const ga = giraffe(gg, gfMat)
    animations.push((t) => ga(t + dx))
  }

  // 5. Carnivore Enclosures (猛兽区: white tiger & African lion)
  const caGroup = group(scene, 0, 0, 0)
  ENCLOSURES.carnivore.forEach((enc, idx) => {
    buildPolyFloor(caGroup, enc.pts, soilMat, 0.06, 9)
    buildPolyFence(caGroup, enc.pts, {
      curbMat: stoneCurb,
      railMat: steelMat,
      curbH: 0.9,
      fenceH: 2.2,
      rails: 4,
      spacing: 3.0,
    })
    const [cx, cz] = polyCenter(enc.pts)
    outcrop(caGroup, boulderMat, cx + 2, height(cx + 2, cz - 2), cz - 2, 2.6, 1.8, 2.1, idx * 7 + 3)
    const cat = group(caGroup, cx - 2.5, height(cx - 2.5, cz + 3.5) + 0.05, cz + 3.5)
    cat.rotation.y = 0.6 + idx * 0.9
    const anim = bigCat(cat, idx % 2 === 0 ? 0xe7dfd2 : 0xc99c62, idx % 2 === 0)
    animations.push((t) => anim(t + idx * 1.4))
  })

  // 6. Panda/Red Panda House yard (way/1152830484)
  buildPolyFloor(scene, ENCLOSURES.panda.pts, soilMat, 0.06, 10)
  buildPolyFence(scene, ENCLOSURES.panda.pts, {
    curbMat: stoneCurb,
    railMat: logMat,
    curbH: 0.6,
    fenceH: 1.25,
    rails: 2,
    spacing: 3.0,
  })

  return animations
}

export function habitat(scene, s) {
  if (s.id === 'monkey') return monkeyStudy(scene, s, macaque)
  return () => {}
}

