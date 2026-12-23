import * as T from 'three'

const V = T.Vector3,
  pi = Math.PI,
  sides = [-1, 1]
const cube = new T.BoxGeometry(),
  pipe = new T.CylinderGeometry(1, 1, 1, 10),
  bulb = new T.SphereGeometry(1, 16, 10)
const axes = new V(0, 1, 0),
  horizontal = new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), pi * 0.5)

// Slightly mottled, nonuniform finish, shared by masonry and painted timber.
function weathered() {
  const data = new Uint8Array(256 * 256 * 4)
  let seed = 127
  for (let i = 0; i < 256 * 256; i++) {
    seed = (seed * 16807) % 2147483647
    const x = ((i % 256) * pi) / 128,
      y = ((i >> 8) * pi) / 128
    const tone =
      211 +
      (seed / 2147483647) * 32 +
      8 * Math.sin(x * 4 + Math.sin(y * 2)) +
      4 * Math.cos(x * 17 - y)
    data.set([tone, tone, tone - 2, 255], i * 4)
  }
  const map = new T.DataTexture(data, 256, 256)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.83,
    bumpMap: map,
    bumpScale: 0.007,
  })
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

// One batch per primitive and surface. Coordinates here are local to the parent.
function parts(parent, mat) {
  const batches = new Map()
  function piece(geometry, color, x, y, z, w, h, d, q) {
    const m = new T.Matrix4().compose(
      new V(x, y, z),
      q || new T.Quaternion(),
      new V(w, h, d),
    )
    if (!batches.has(geometry)) batches.set(geometry, [])
    batches.get(geometry).push([m, new T.Color(color)])
  }
  function box(...args) {
    piece(cube, ...args)
  }
  function sphere(...args) {
    piece(bulb, ...args)
  }
  function beam(color, r, a, b) {
    const mid = a.clone().lerp(b, 0.5),
      delta = b.clone().sub(a)
    piece(
      pipe,
      color,
      ...mid,
      r,
      delta.length() + 0.01,
      r,
      new T.Quaternion().setFromUnitVectors(axes, delta.normalize()),
    )
  }
  function finish() {
    batches.forEach((items, geo) => {
      const mesh = new T.InstancedMesh(geo, mat, items.length)
      items.forEach(([m, c], i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, c)
      })
      mesh.castShadow = mesh.receiveShadow = true
      parent.add(mesh)
    })
  }
  return { box, beam, piece, sphere, finish }
}

function inscription(parent, text, x, y, z, width, height, vertical = false) {
  const board = document.createElement('canvas'),
    c = board.getContext('2d')
  board.width = vertical ? 192 : 1024
  board.height = vertical ? 1216 : 256
  const { width: w, height: h } = board
  c.fillStyle = vertical ? '#49463f' : '#282f2e'
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#b48d50'
  for (const k of [6, 15]) {
    c.lineWidth = k === 6 ? 6 : 2
    c.strokeRect(k, k, w - 2 * k, h - 2 * k)
  }
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font =
    'bold ' +
    (vertical ? 86 : 164) +
    'px "Kaiti SC",KaiTi,"Noto Serif CJK SC",serif'
  c.shadowColor = '#110d08'
  c.shadowBlur = 6
  c.shadowOffsetY = 4
  c.fillStyle = '#ffdd8f'
  Array.from(text).forEach((char, i) => {
    const t = (i + 0.5) / text.length
    c.fillText(
      char,
      vertical ? w * 0.5 : 30 + (w - 60) * t,
      vertical ? 45 + (h - 90) * t : h * 0.51,
    )
  })
  const map = new T.CanvasTexture(board)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshStandardMaterial({
    map,
    roughness: 0.74,
    emissiveMap: map,
    emissive: 0x555149,
  })
  for (const side of sides) {
    const sign = new T.Mesh(new T.PlaneGeometry(width, height), material)
    sign.position.set(x, y, z * side)
    if (side < 0) sign.rotation.y = pi
    parent.add(sign)
  }
}

const slate = 0x35494b,
  edge = 0x66716b,
  ink = 0x223937,
  brass = 0xd5aa60,
  red = 0x873524
// Sweep cap tiles up each slope. The ridge narrows and the eave corners turn upwards.
function tiledRoof(parent, b, x, y, span, depth, rise) {
  const roof = new T.BufferGeometry()
  const points = [],
    indices = [],
    steps = 6,
    n = 2 * Math.ceil(span / 0.35)
  const pt = (side, u, t) =>
    new V(
      x + span * 0.5 * u * (1 - 0.18 * t),
      y +
        rise *
          (t * 0.36 + 0.64 * t * t + 0.4 * Math.abs(u) ** 6 * (1 - t) ** 2),
      side * depth * (1 - t),
    )
  for (const side of sides) {
    for (let i = 0; i <= n; i++) {
      const u = (2 * i) / n - 1
      for (let j = 0; j <= steps; j++) {
        const p = pt(side, u, j / steps),
          k = points.length / 3
        points.push(...p)
        if (j > 0 && i > 0)
          indices.push(k - steps - 2, k - 1, k, k - steps - 2, k, k - steps - 1)
        if (j > 0)
          b.beam(i % 3 ? slate : edge, 0.041, pt(side, u, (j - 1) / steps), p)
        if (j === 0) {
          if (i) b.beam(ink, 0.096, pt(side, u - 2 / n, 0), p)
          b.sphere(edge, ...p, 0.067, 0.067, 0.089)
          b.box(red, p.x, p.y - 0.105, p.z * 0.81, 0.105, 0.115, 0.58)
        }
      }
    }
    const tip = pt(side, 1, 1)
    const peak = new V(x + side * (tip.x - x), tip.y, 0)
    const tail = peak.clone().add(new V(side * 0.35, 0.12, 0))
    b.beam(edge, 0.115, peak, tail)
    b.beam(edge, 0.09, tail, tail.clone().add(new V(side * 0.12, 0.21, 0)))
  }
  b.beam(edge, 0.135, pt(1, -1, 1), pt(1, 1, 1))
  roof.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  roof.setIndex(indices)
  roof.computeVertexNormals()
  const mesh = new T.Mesh(
    roof,
    new T.MeshStandardMaterial({
      color: slate,
      side: T.DoubleSide,
      roughness: 0.67,
    }),
  )
  mesh.receiveShadow = mesh.castShadow = true
  parent.add(mesh)
}

function arch(parent, north, material) {
  const b = parts(parent, material),
    stone = north ? 0xc5b9a3 : 0xcec9ba
  const frame = north ? red : 0x928c7f
  const inner = 3.6,
    outer = 6.95
  for (const side of sides) {
    for (const offset of [inner, outer]) {
      const x = side * offset,
        h = offset === inner ? 6.31 : 4.72
      b.box(stone, x, h * 0.5 - 0.56, 0, 0.64, h + 1.12, 0.68)
      for (const [height, width, depth, color] of [
        [-0.06, 1.42, 1.18, 0x807c71],
        [0.59, 1.17, 0.18, stone],
        [0.96, 0.98, 0.57, 0x989588],
        [1.27, 1.12, 0.13, stone],
        [1.4, 0.88, 0.13, 0x7f7c74],
        [h - 0.22, 0.9, 0.19, stone],
      ]) {
        b.box(color, x, height, 0, width, depth, width)
      }
      for (const face of sides) {
        b.box(0x87837c, x, 2.42, face * 0.344, 0.455, 1.8, 0.032)
        b.box(stone, x, 2.42, face * 0.369, 0.38, 1.72, 0.023)
        for (let j = 0; j < 3; j++) {
          b.box(
            j === 1 ? frame : ink,
            x,
            h + j * 0.14,
            face * 0.15,
            0.96 + j * 0.32,
            0.17,
            0.69 + j * 0.22,
          )
        }
      }
    }
  }
  for (const index of [-1, 0, 1]) {
    const middle = !index
    const x = index * (inner + outer) * 0.5,
      h = middle ? 5.54 : 3.96,
      w = middle ? inner * 2 : outer - inner
    for (const [dy, d, thick, color] of [
      [0, 0.76, 0.83, frame],
      [-0.68, 0.18, 0.57, frame],
      [-0.53, 0.11, 0.72, brass],
      [0.47, 0.14, 0.92, ink],
      [0.6, 0.13, 1.04, brass],
      [1, 0.21, 1.33, frame],
    ]) {
      b.box(color, x, h + dy, 0, w + 0.19, d, thick)
    }
    for (let j = -3; j <= 3; j++) {
      const dx = x + (j * w) / 7
      b.box(ink, dx, h + 0.82, 0, 0.26, 0.28, 1.16)
      b.box(0x437367, dx, h + 0.92, 0, 0.58, 0.12, 1.32)
      for (const sign of sides) {
        if (!middle || Math.abs(j) > 2) {
          b.box(ink, dx, h, sign * 0.425, 0.385, 0.39, 0.05)
          b.sphere(brass, dx, h, sign * 0.46, 0.102, 0.102, 0.031)
        }
      }
    }
    tiledRoof(
      parent,
      b,
      x,
      h + 1.16,
      w + (middle ? 2.05 : 1.19),
      middle ? 1.55 : 1.16,
      middle ? 1.34 : 1.05,
    )
  }
  const w = north ? 4.55 : 3.64
  b.box(0xbb8f55, 0, 5.58, 0, w + 0.16, 1.31, 1.07)
  inscription(parent, north ? '昆明动物园' : '圆通山', 0, 5.58, 0.54, w, 1.16)
  if (north)
    for (const s of sides) {
      const x = 2.76 * s
      b.beam(ink, 0.021, new V(x, 4.76, 0), new V(x, 4.45, 0))
      b.sphere(0xba3622, x, 4.09, 0, 0.29, 0.42, 0.29)
      for (const y of [3.69, 4.49])
        b.piece(pipe, brass, x, y, 0, 0.146, 0.085, 0.146)
      b.beam(0xd9a640, 0.039, new V(x, 3.68, 0), new V(x, 3.38, 0))
    }
  b.finish()
}
function memorial(parent, material) {
  const b = parts(parent, material),
    stone = 0xbdb6aa,
    granite = 0x777369
  for (let i = 0; i < 6; i++) {
    const size = 9.15 - i * 0.71
    b.box(
      i % 2 ? 0x96948c : 0xaba89f,
      0,
      -0.56 + 0.175 * i,
      0,
      size,
      1.24,
      size,
    )
  }
  for (const [y, w, h, c] of [
    [1.1, 4, 0.38, granite],
    [1.39, 3.71, 0.22, stone],
    [1.98, 3.31, 1.04, granite],
    [2.55, 3.69, 0.18, stone],
    [2.76, 3.05, 0.26, granite],
    [2.96, 2.68, 0.17, stone],
    [9.63, 2.5, 0.24, granite],
    [9.84, 2.72, 0.18, stone],
    [10, 2.41, 0.17, granite],
  ]) {
    b.box(c, 0, y, 0, w, h, w)
  }
  for (let i = 0; i < 10; i++) {
    const w = 2.425 - i * 0.031
    b.box(stone, 0, 3.36 + i * 0.65, 0, w, 0.647, w)
  }
  b.box(granite, 0, 6.24, 0, 1.14, 5.94, 2.46)
  inscription(
    parent,
    '滇西抗战阵亡将士纪念碑',
    0,
    6.24,
    1.237,
    0.93,
    5.76,
    true,
  )
  for (const side of sides)
    for (let j = -3; j <= 3; j++) {
      const x = 3.67 * side,
        z = j * 1.07
      b.box(granite, x, 0.88, z, 0.26, 1.26, 0.26)
      b.box(stone, x, 1.56, z, 0.33, 0.12, 0.33)
      b.sphere(stone, x, 1.72, z, 0.14, 0.17, 0.14)
      if (j < 3) b.box(stone, x, 1.31, z + 0.535, 0.125, 0.14, 1.07)
    }
  b.finish()
}

const enamel = 0xeddfc1,
  iron = 0x234953,
  axle = 0x92a3a1
function cabin(parent, color, metal, glass) {
  const b = parts(parent, metal)
  b.box(color, 0, -1.91, 0, 2.03, 0.68, 2.19)
  b.box(iron, 0, -2.24, 0, 1.94, 0.08, 2.06)
  b.box(enamel, 0, -1.58, 0, 2.11, 0.091, 2.26)
  b.box(color, 0, -0.265, 0, 2.16, 0.136, 2.31)
  b.box(enamel, 0, -0.368, 0, 2.12, 0.066, 2.26)
  b.box(iron, 0, -0.123, 0, 0.28, 0.25, 1.62)
  b.piece(pipe, axle, 0, 0, 0, 0.095, 2.82, 0.095, horizontal)
  for (const s of sides) {
    b.box(iron, s * 0.72, -1.69, 0, 0.41, 0.18, 1.94)
    b.box(axle, s * 1.01, -1.355, 0, 0.048, 0.052, 2.2)
    b.box(enamel, 0, -1.36, s * 1.09, 2.07, 0.041, 0.069)
    for (const end of sides)
      b.box(enamel, s * 0.978, -0.981, end * 1.067, 0.079, 1.31, 0.076)
    b.box(axle, s * 1.016, -0.95, 0, 0.067, 1.31, 0.054)
  }
  const windows = new T.Mesh(new T.BoxGeometry(2.01, 1.14, 2.14), glass)
  windows.position.y = -0.967
  parent.add(windows)
  b.finish()
}

function ferris(parent, material) {
  const metal = new T.MeshStandardMaterial({ metalness: 0.32, roughness: 0.36 })
  const glass = new T.MeshStandardMaterial({
    color: 0xacd6dc,
    transparent: true,
    opacity: 0.105,
    side: T.DoubleSide,
    roughness: 0.17,
    depthWrite: false,
  })
  const b = parts(parent, metal),
    stand = parts(parent, material)
  for (const s of sides) {
    for (const end of sides) {
      const foot = new V(s * 7.42, -14.35, end * 3.62)
      stand.box(0x928e83, foot.x, -14.93, foot.z, 2.53, 2.12, 2.61)
      b.box(iron, foot.x, -13.88, foot.z, 1.41, 0.18, 1.34)
      b.beam(iron, 0.382, foot, new V(0, 0, end * 2.38))
      b.beam(
        0x43666d,
        0.154,
        foot.clone().add(new V(-s * 0.74, 0, 0)),
        new V(0, -1, end * 2.37),
      )
    }
    b.beam(
      iron,
      0.18,
      new V(7.25, -13.5, s * 3.5),
      new V(-7.25, -13.5, s * 3.5),
    )
    b.piece(pipe, brass, 0, 0, s * 2.54, 0.84, 0.32, 0.84, horizontal)
    b.piece(pipe, red, 0, 0, s * 2.74, 0.66, 0.19, 0.66, horizontal)
    b.sphere(enamel, 0, 0, s * 2.87, 0.34, 0.34, 0.11)
  }
  b.piece(pipe, axle, 0, 0, 0, 0.57, 5.08, 0.57, horizontal)
  stand.box(0xbab09d, 0, -14.61, 0, 11, 2.04, 4.7)
  for (let i = 0; i < 6; i++)
    stand.box(0xa29f98, 0, -13.81 - i * 0.17, 2.59 + i * 0.4, 5, 0.39, 0.41)
  b.finish()
  stand.finish()
  const rim = group(parent),
    frame = parts(rim, metal)
  const pt = (a, r, z) => new V(Math.sin(a) * r, -Math.cos(a) * r, z)
  for (let j = 0; j < 48; j++) {
    const a = (j * pi) / 24,
      next = a + pi / 24
    for (const s of sides) {
      const z = s * 1.36
      const outer = pt(a, 11, z),
        inner = pt(a, 10.39, z)
      frame.beam(red, 0.097, outer, pt(next, 11, z))
      frame.beam(enamel, 0.054, inner, pt(next, 10.39, z))
      frame.beam(enamel, 0.04, inner, outer)
      frame.beam(brass, 0.038, inner, pt(next, 11, z))
      if (j % 3 === 0) {
        frame.beam(enamel, 0.083, pt(a, 1, z), inner)
        frame.beam(axle, 0.038, pt(a + 0.27, 0.91, -z), inner)
        frame.beam(enamel, 0.078, pt(a, 3.6, z), pt(a + pi / 8, 3.6, z))
        frame.beam(axle, 0.036, pt(a, 0.78, z), pt(a + pi / 8, 3.6, z))
        frame.sphere(brass, ...pt(a, 11, z * 1.045), 0.161, 0.161, 0.094)
      }
    }
    if (j % 3 === 0) frame.beam(axle, 0.08, pt(a, 11, -1.4), pt(a, 11, 1.4))
  }
  frame.finish()
  const colors = [0x954032, 0x39726c, 0xcca14b, 0x2f526b]
  const templates = colors.map((color) => {
    const template = new T.Group()
    cabin(template, color, metal, glass)
    return template
  })
  const cars = Array.from({ length: 16 }, (_, j) => {
    const car = templates[j % 4].clone()
    rim.add(car)
    car.position.copy(pt((j * pi) / 8, 11, 0))
    return car
  })
  // Keep the suspension points on the rim while gravity keeps the seats level.
  return (angle) => {
    rim.rotation.z = angle
    cars.forEach((car) => (car.rotation.z = -angle))
    return cars[0].localToWorld(new V(0, -0.87, 0))
  }
}

export function buildArchitecture(scene, stops, height) {
  const material = weathered()
  let rotateWheel
  for (const stop of stops) {
    const [x, z] = stop.look
    if (stop.id === 'wheel') {
      const base = group(scene, x, height(x, z) + 14.5, z)
      base.rotation.y = -1.12
      rotateWheel = ferris(base, material)
    } else if (['gate', 'hill', 'memorial'].includes(stop.id)) {
      const base = group(scene, x, height(x, z), z)
      base.rotation.y = Math.atan2(stop.x - x, stop.z - z)
      if (stop.id === 'memorial') memorial(base, material)
      else {
        arch(base, stop.id === 'gate', material)
      }
    }
  }
  return rotateWheel
}
