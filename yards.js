import { catYards } from './carnivore-fittings.js'
import * as T from 'three'
import { ENCLOSURES } from './park-data.js'
import { height, pip, polyEdgeDist } from './park.js'
const V = T.Vector3
const turn = (a) => new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), a)

function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

// An original painted forest in the palette of the 2022 elephant hall photo.
// Separate depth planes, buttress roots and foliage break up the long back wall.
function canopy() {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 512
  const ctx = c.getContext('2d'),
    rand = seeded(351)
  const sky = ctx.createLinearGradient(0, 0, 0, 512)
  for (const [t, col] of [
    [0, '#235754'],
    [0.38, '#66aecf'],
    [0.68, '#91b1aa'],
    [1, '#39452e'],
  ])
    sky.addColorStop(t, col)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, c.width, c.height)
  function leaves(x, y, w, h, colors, n) {
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2,
        r = Math.sqrt(rand())
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)]
      ctx.beginPath()
      ctx.ellipse(
        x + Math.sin(a) * r * w,
        y + Math.cos(a) * r * h,
        3 + rand() * 17,
        2 + rand() * 6,
        a,
        0,
        Math.PI * 2,
      )
      ctx.fill()
    }
  }
  for (let layer = 0; layer < 3; layer++) {
    for (let x = 0; x < 2130; x += (55 + rand() * 75) * (layer + 1)) {
      let base = 334 + layer * 68 + rand() * 44
      const bark = ['#416975', '#335b58', '#343d39'][layer]
      const foliage = [
        ['#4b7b85', '#619699', '#539096'],
        ['#275963', '#35654a', '#5a8663'],
        ['#153f39', '#2f6752', '#4e7c45', '#205144'],
      ][layer]
      for (let k = 0; k < 6; k++) {
        let u = x + rand() * 20,
          v = base
        const dx = (rand() - 0.5) * 65
        for (let j = 0; j < 9; j++) {
          const a = u + dx * 0.12 * j + rand() * 26 - 13,
            b = v - 23 - rand() * 27
          ctx.lineWidth = (1 + layer) * (10 - j) * 1.25
          ctx.lineCap = 'round'
          ctx.strokeStyle = bark
          ctx.beginPath()
          ctx.moveTo(u, v)
          ctx.lineTo(a, b)
          ctx.stroke()
          u = a
          v = b
        }
        leaves(u, v, 90, 64, foliage, 220)
      }
      leaves(x, base, 120, 50, foliage, 290)
    }
  }
  for (let i = 0; i < 60; i++)
    leaves(
      rand() * 2048,
      497 - rand() * 85,
      66,
      35,
      ['#224b31', '#547832', '#94a945', '#9b844b'],
      85,
    )
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return new T.MeshStandardMaterial({ map: tex, roughness: 0.87 })
}

function elephantHouse(scene, parts, material) {
  const house = new T.Group()
  house.position.set(-239, height(-239, -118), -118)
  house.rotation.y = Math.PI + 0.055
  scene.add(house)
  const b = parts(house, material)
  b.box(0x64948a, 0, 3.97, 0, 45, 8, 10.4)
  b.box(0x40554e, 0, 8.08, 0, 45.7, 0.27, 11.1)
  b.box(0x57716d, 0, 8.48, 5.1, 45.3, 0.77, 0.3)
  b.box(0x798586, 0, 0.41, 5.31, 45, 0.82, 0.37)
  const art = new T.Mesh(new T.PlaneGeometry(44.96, 7.13), canopy())
  art.position.set(0, 4.36, 5.235)
  art.receiveShadow = true
  house.add(art)
  for (let i = -2; i <= 2; i++) {
    const x = i * 8.5
    b.box(0x222521, x, 2.34, 5.57, 3.36, 4.62, 0.78)
    b.box(0x485956, x, 4.75, 5.77, 3.96, 0.35, 1.41)
    for (const side of [-1, 1]) {
      b.box(0x798685, x + side * 1.74, 2.35, 5.69, 0.34, 4.68, 0.94)
      b.box(0x354846, x + side * 3.92, 4.6, 5.44, 0.19, 7.45, 0.36)
    }
    for (let j = -3; j <= 3; j++)
      b.box(0x43504b, x + j * 0.435, 2.35, 6.01, 0.092, 4.56, 0.084)
    b.box(0x554635, x, 1.52, 6.04, 3.59, 0.12, 0.15)
  }
  for (let k = 0; k <= 10; k++) {
    const x = -19.5 + k * 3.9
    b.box(0x885535, x, 1.64, 9.2, 0.2, 3.32, 0.26)
    if (k === 10) continue
    for (let j = 0; j < 4; j++)
      b.box(0x825136, x + 1.95, 0.52 + j * 0.8, 9.2, 3.97, 0.12, 0.12)
  }
  b.finish()
}
function giraffeHouse(scene, parts, material) {
  const pts = ENCLOSURES.giraffe.pts
  const b = parts(scene, material)
  // Long white boundary wall and pale green stable behind the paddock.
  for (const i of [3, 4]) {
    const [x, z] = pts[i],
      [a, c] = pts[(i + 1) % pts.length]
    const rot = -Math.atan2(c - z, a - x),
      len = Math.hypot(a - x, c - z)
    const y = height(x, z)
    b.box(
      0xeeeadd,
      (x + a) / 2,
      y + 2.26,
      (z + c) / 2,
      len,
      0.01 + 4.6,
      0.38,
      turn(rot),
    )
    b.box(
      0xccc9c1,
      (x + a) / 2,
      y + 4.58,
      (z + c) / 2,
      len + 0.26,
      0.16,
      0.54,
      turn(rot),
    )
  }
  const wall = new T.Group()
  wall.position.set(148.6, height(148.6, -115), -115)
  wall.rotation.y = -0.53
  scene.add(wall)
  const s = parts(wall, material)
  s.box(0x88aaa1, 0, 3.28, 0, 13.3, 6.6, 8)
  s.box(0x455951, 0, 6.65, 0, 13.8, 0.24, 8.45)
  for (const x of [-4, 0, 4]) {
    s.box(0x293934, x, 2.84, 4.09, 2.64, 5.6, 0.21)
    s.box(0x465646, x, 5.82, 4.78, 3, 0.15, 2)
    for (let i = -2; i <= 2; i++)
      s.box(0x657677, x + i * 0.5, 2.84, 4.22, 0.066, 5.6, 0.09)
  }
  s.finish()
  // A tall feeding rack and a forked browsing post.
  const y = height(171, -107)
  b.beam(0x53382a, 0.22, new V(171, y, -107), new V(170.5, y + 6.68, -106))
  b.beam(
    0x644333,
    0.16,
    new V(170.65, y + 4, -106.5),
    new V(172.6, y + 6.34, -108),
  )
  b.box(0x8b7944, 170.6, y + 4.6, -106, 1.55, 0.79, 1.55)
  for (let i = -3; i <= 3; i++)
    for (const flip of [-1, 1]) {
      b.box(
        0x52422f,
        170.6 + i * 0.29,
        y + 4.51,
        -106 + flip * 0.84,
        0.057,
        1.45,
        0.06,
      )
      b.box(
        0x52422f,
        170.6 + flip * 0.84,
        y + 4.51,
        -106 + i * 0.29,
        0.06,
        1.45,
        0.057,
      )
    }
  b.finish()
}

function grass(parent, enc, seed, dense) {
  const pts = enc.pts
  const xx = pts.map((p) => p[0]),
    zz = pts.map((p) => p[1])
  const x0 = Math.min(...xx),
    z0 = Math.min(...zz),
    w = Math.max(...xx) - x0,
    d = Math.max(...zz) - z0
  const rand = seeded(seed),
    pos = [],
    col = []
  const base = new T.Color(0x3d3924)
  const dry = new T.Color(0x988353),
    green = new T.Color(0x6a7739)
  const tip = new T.Color(),
    mid = new T.Color()
  const vertex = (x, y, z, c) => {
    pos.push(x, y, z)
    col.push(c.r, c.g, c.b)
  }
  for (let i = 0; i < w * d * 3; i++) {
    const x = x0 + rand() * w,
      z = z0 + rand() * d
    if (!pip(x, z, pts)) continue
    const edge = polyEdgeDist(x, z, pts)
    const cover =
      0.51 +
      0.19 * Math.sin(1.13 * x + 0.58 * z) +
      0.15 * Math.cos(z * 2.1) +
      0.14 * Math.sin(x * 2.42 - z * 0.67)
    if (
      edge < 0.55 ||
      edge >
        (dense ? 7.1 : 3.35) + Math.sin(x * 0.5 + Math.cos(z * 0.6)) * 1.65 ||
      rand() > cover + 0.17
    )
      continue
    const q = (0.058 + 0.107 * rand()) * (0.69 + 0.56 * cover)
    const y = height(x, z) + 0.056
    // Narrow bent leaves radiate from one clump, with dark roots and
    // straw-coloured tips on the drier patches at the centre of the yard.
    for (let k = 0; k < 5; k++) {
      const a = k * 2.4 + rand() * 0.84
      const h = q * (rand() * 0.7 + 0.55)
      const reach = h * (0.4 + rand() * 0.62)
      const width = 0.003 + rand() * 0.006
      const u = x + rand() * 0.21 - 0.105,
        v = z + rand() * 0.21 - 0.105
      const s = Math.sin(a),
        c = Math.cos(a)
      const xx = u + reach * c * 0.33,
        zz = v - reach * s * 0.33,
        yy = y + h * 0.69
      tip
        .copy(dry)
        .lerp(green, Math.min(1, cover + 0.37 * rand()))
        .multiplyScalar(0.64 + rand() * 0.55)
      mid.copy(base).lerp(tip, 0.56)
      vertex(u + s * width, y, v + c * width, base)
      vertex(u - s * width, y, v - c * width, base)
      vertex(xx + s * width * 0.69, yy, zz + c * width * 0.69, mid)
      vertex(xx + s * width * 0.69, yy, zz + c * width * 0.69, mid)
      vertex(u - s * width, y, v - c * width, base)
      vertex(xx - s * width * 0.69, yy, zz - c * width * 0.69, mid)
      vertex(xx + s * width * 0.69, yy, zz + c * width * 0.69, mid)
      vertex(xx - s * width * 0.69, yy, zz - c * width * 0.69, mid)
      vertex(u + reach * c, y + h, v - reach * s, tip)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  const blades = new T.Mesh(
    g,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
  )
  blades.receiveShadow = true
  parent.add(blades)
}

export function habitatDetails(scene, parts, material) {
  elephantHouse(scene, parts, material)
  giraffeHouse(scene, parts, material)
  const b = parts(scene, material)
  const yards = catYards(scene, b)
  for (const [i, enc] of ENCLOSURES.carnivore.entries()) {
    const x = [-31, -89, -138, -177][i],
      z = [-95, -115, -135, -134][i],
      y = height(x, z)
    for (const dx of [-3, 3])
      for (const dz of [-1.75, 1.75])
        b.box(0x654633, x + dx, y + 1.65, z + dz, 0.24, 3.3, 0.24)
    for (let k = 0; k < 13; k++)
      b.box(0x89694d, x, y + 3.25, z - 2.27 + 0.38 * k, 7.45, 0.22, 0.368)
    yards.build(enc, x, y, z, i)
    for (const side of [-1, 1]) {
      b.box(0x47372b, x, y + 3.04, z + side * 1.75, 7.17, 0.22, 0.25)
      for (const end of [-1, 1]) {
        const support = new V(x + 3 * end, y + 2.22, z + side * 1.75)
        b.beam(
          0x514032,
          0.092,
          support,
          new V(x + 2.13 * end, y + 3.01, z + side * 1.75),
        )
        b.box(
          0x454d49,
          x + 3 * end,
          y + 0.34,
          z + side * 1.75,
          0.296,
          0.62,
          0.296,
        )
      }
    }
  }
  yards.finish()
  b.finish()
  ;[
    ENCLOSURES.elephant_main,
    ENCLOSURES.giraffe,
    ENCLOSURES.rhino,
    ...ENCLOSURES.carnivore,
  ].forEach((e, i) => grass(scene, e, 101 + i, i === 1 || i > 2))
}

// The long red grilles facing Monkey Hill are visible behind the rope tower
// in the 2024 photographs. Fit bays to the mapped front of way/1137593417.
export function primateFront(scene, pts, roofY, parts, material) {
  const [x, z] = pts[3],
    [a, c] = pts[2]
  const len = Math.hypot(a - x, c - z)
  const frame = new T.Group()
  frame.position.set((x + a) * 0.5, roofY, (z + c) * 0.5)
  frame.rotation.y = -Math.atan2(c - z, a - x)
  scene.add(frame)
  const b = parts(frame, material)
  b.box(0x403f38, 0, -3.4, 0.08, len, 6.65, 0.18)
  b.box(0x364f46, 0, -4.63, 0.23, len, 3.34, 0.12)
  b.box(0x53667a, 0, -2.28, 0.25, len, 1.35, 0.16)
  const bays = 10,
    pitch = len / bays
  for (let i = 0; i <= bays; i++) {
    const x = -len / 2 + i * pitch
    b.box(0x63382e, x, -3.1, 0.61, 0.162, 6.2, 0.18)
    if (i === bays) break
    for (let j = 1; j < 21; j++)
      b.box(0x60443c, x + (j * pitch) / 21, -2.47, 0.614, 0.029, 4.81, 0.03)
    b.box(0x7c6759, x + pitch / 2, -5.01, 0.5, pitch, 0.6, 0.23)
    b.box(0x262d28, x + 0.85, -4.68, 0.33, 0.66, 1.72, 0.06)
    b.beam(
      0x655438,
      0.083,
      new V(x + 0.1, -4, 0.45),
      new V(x + pitch - 0.18, -3.2 - 0.6 * Math.sin(i * 2), 0.4),
    )
  }
  for (const y of [0, -0.22, -1.85, -3.1, -4.86])
    b.box(0x733b34, 0, y, 0.66, len + 0.22, 0.11, 0.11)
  b.box(0x7a5247, 0, 0.04, 0.39, len + 0.4, 0.19, 0.95)
  b.finish()
}
