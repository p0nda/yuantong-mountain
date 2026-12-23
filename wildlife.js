import { monkeyStudy } from './monkey.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sculpt } from './wildlife-sculpt.js'
import * as T from 'three'
import { grain, hide } from './materials.js'
import { height, circuit } from './park.js'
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

export function habitat(scene, s, add, beam) {
  if (s.id === 'monkey')return monkeyStudy(scene,s,macaque)
  const [x,z]=s.look,
    rhino = s.id === 'rhino'
  const r = rhino ? 4.05 : 8
  const radius = boundary(s, r)
  const direction = Math.atan2(s.x - x, s.z - z)
  const point = (a, h, k = 1) => {
    const R = radius(a) * k
    const X = x + Math.sin(a) * R,
      Z = z + Math.cos(a) * R
    return new V(X, height(X, Z) + h, Z)
  }
  const exhibits = group(scene, 0, 0, 0)
  const sand = grain('sand')
  sand.repeat.set(3, 3)
  const stone = new T.MeshStandardMaterial({
    color: 0xb7b8b5,
    map: sand,
    bumpMap: sand,
    bumpScale: 0.083,
    vertexColors: true,
  })
  const count = rhino ? 18 : 28
  const wood = grain('bark')
  const log = new T.MeshStandardMaterial({
    color: 0xd8bf9e,
    map: wood,
    bumpMap: wood,
    bumpScale: 0.036,
  })
  const baseStone = new T.MeshStandardMaterial({
    map: sand,
    bumpMap: sand,
    bumpScale: 0.059,
    color: 0xaf9482,
  })
  const borderHeight = (a) =>
    0.575 +
    0.955 * T.MathUtils.smoothstep(-Math.cos(a - direction), -0.22, 0.61)
  for (let i = 0; i < count; i++) {
    const a = (2 * Math.PI * i) / count,
      b = (2 * Math.PI * (i + 1)) / count
    const top = borderHeight(a),
      next = borderHeight(b)
    // Continuous low retaining lip and a higher wall behind resting animals.
    const A = point(a, 0),
      B = point(b, 0),
      center = A.clone().lerp(B, 0.5)
    const depth = (top + next) * 0.217
    const wall = put(
      exhibits,
      new T.BoxGeometry(
        Math.hypot(A.x - B.x, A.z - B.z) + 0.061,
        depth + 0.12,
        0.223,
      ),
      baseStone,
      ...center,
    )
    const wp = wall.geometry.attributes.position
    for (let j = 0; j < wp.count; j++) {
      const sign = Math.sign(wp.getX(j))
      const shoulder = wp.getY(j) > 0 ? (next - top) * 0.217 : 0
      wp.setY(j, wp.getY(j) + sign * ((B.y - A.y) * 0.5 + shoulder))
    }
    wall.geometry.computeVertexNormals()
    wall.rotation.y = -Math.atan2(B.z - A.z, B.x - A.x)
    wall.position.y += depth * 0.5 - 0.086
    const post = put(
      exhibits,
      new T.CylinderGeometry(0.087, 0.117, top + 0.175, 12),
      log,
      ...point(a, top * 0.5),
    )
    post.rotation.z = Math.cos(i * 13) * 0.024
    for (const offset of [0, -0.23]) {
      const C = point(a, top + offset),
        D = point(b, next + offset)
      const rail = put(
        exhibits,
        new T.CylinderGeometry(0.064, 0.068, C.distanceTo(D) + 0.034, 10),
        log,
        ...C.clone().lerp(D, 0.5),
      )
      rail.quaternion.setFromUnitVectors(new V(0, 1, 0), D.sub(C).normalize())
    }
    if (Math.cos(a - direction) < -0.2) {
      const back = point(a, 0.15, 1.174)
      outcrop(
        exhibits,
        stone,
        ...back,
        1.34,
        0.83 + 0.421 * Math.cos(5 * i),
        1.179,
        i,
      )
    }
  }
  // Batch static fences per material so inactive habitats do not add hundreds
  // of draw calls. Meshes in each batch share UVs and local geometry layout.
  for (const material of [log, baseStone, stone]) {
    const parts = exhibits.children.filter((m) => m.material === material)
    for (const m of parts) {
      m.updateMatrix()
      m.geometry.applyMatrix4(m.matrix)
      exhibits.remove(m)
    }
    put(
      exhibits,
      mergeGeometries(parts.map((m) => m.geometry)),
      material,
      0,
      0,
      0,
    )
    for (const m of parts) m.geometry.dispose()
  }
  const poses = (rhino ? [0] : [-1, 0, 1]).map((j) => {
    const dx = j * 4.03
    const dz = rhino ? 0 : j === 0 ? -3.65 : 1
    return { dx, dz, j }
  })
  const floor = new T.RingGeometry(0.0001, r, count * 4, 56).rotateX(
    -Math.PI / 2,
  )
  const p = floor.attributes.position
  const lighting = []
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getZ(i)
    const angle = Math.atan2(u, v)
    const dist = Math.hypot(u, v) / r
    // Match the fence segments exactly along the rim.
    const delta = (2 * Math.PI) / count
    const lower = Math.floor(angle / delta) * delta
    const upper = lower + delta
    const t = (angle - lower) / delta
    const a =
      dist *
      T.MathUtils.lerp(
        Math.sin(lower) * radius(lower),
        Math.sin(upper) * radius(upper),
        t,
      )
    const b =
      dist *
      T.MathUtils.lerp(
        Math.cos(lower) * radius(lower),
        Math.cos(upper) * radius(upper),
        t,
      )
    let occlusion = 0
    for (const { dx, dz, j } of poses) {
      const k = rhino ? 1.44 : j === 1 ? 1.14 : 1.71
      occlusion += Math.exp(-((a - dx) ** 2 + (b - dz) ** 2) / (k * k))
    }
    const noise =
      0.42 * Math.sin(a * 1.38 + 2 * b) +
      0.21 * Math.sin(5 * b + a) +
      0.34 * Math.cos(6 * a - 2 * b)
    const shadow = Math.max(
      0.079,
      0.88 - 1.47 * occlusion - 0.46 * dist ** 12 + 0.143 * noise,
    )
    lighting.push(shadow, shadow, shadow)
    p.setXYZ(
      i,
      a,
      height(x + a, z + b) +
        0.084 +
        0.035 * noise * (1 - Math.min(1, occlusion * 2)),
      b,
    )
    floor.attributes.uv.setXY(i, a / 9, b / 9)
  }
  floor.setAttribute('color', new T.Float32BufferAttribute(lighting, 3))
  floor.computeVertexNormals()
  put(
    exhibits,
    floor,
    new T.MeshStandardMaterial({
      map: sand,
      vertexColors: true,
      bumpMap: sand,
      bumpScale: 0.044,
    }),
    x,
    0,
    z,
  )
  const skin = solid(rhino ? 0xdec7ac : 0xa9a4a1)
  skin.map = skin.bumpMap = hide(false)
  skin.bumpScale = 0.045
  const updates = []
  for (const { dx, dz, j } of poses) {
    const px = x + dx,
      pz = z + dz,
      base = height(px, pz) + 0.084
    const g = group(exhibits, px, base - 0.026, pz)
    g.rotation.y = Math.atan2(s.x - px, s.z - pz) + (rhino ? 0.477 : j * 0.389)
      const normal = new V(
        height(px - 0.5, pz) - height(px + 0.5, pz),
        1,
        height(px, pz - 0.5) - height(px, pz + 0.5),
      ).normalize()
      g.quaternion.premultiply(
        new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), normal),
      )
      if (!rhino && j === 1) g.scale.setScalar(0.638)
    const animate = { rhino: restingRhino, elephant }[s.id](
      g,
      skin,
    )
    updates.push((t) => animate(t + 2 * j))
  }
  return (t) => updates.forEach((fn) => fn(t))
}
