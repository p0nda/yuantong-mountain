import { habitatDetails, primateFront } from './yards.js'
import { buildEntrance } from './entrance.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MONUMENTS, RIDES, WATER, BUILDINGS, ENCLOSURES } from './park-data.js'
import { LEVELS } from './park.js'
import {
  ashlarStone,
  parkFacade,
  tileRoofTex,
  waterMaterial,
} from './materials.js'

const V = T.Vector3,
  pi = Math.PI,
  sides = [-1, 1]
const cube = new T.BoxGeometry(),
  pipe = new T.CylinderGeometry(1, 1, 1, 10),
  bulb = new T.SphereGeometry(1, 14, 9)
const axes = new V(0, 1, 0),
  horizontal = new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), pi * 0.5)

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
    roughness: 0.84,
    bumpMap: map,
    bumpScale: 0.008,
  })
}

function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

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
  function finish(cast = true) {
    batches.forEach((items, geo) => {
      const mesh = new T.InstancedMesh(geo, mat, items.length)
      items.forEach(([m, c], i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, c)
      })
      mesh.castShadow = cast
      mesh.receiveShadow = true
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

function tiledRoof(parent, b, x, y, span, depth, rise) {
  const roof = new T.BufferGeometry()
  const points = [],
    indices = [],
    steps = 5,
    n = 2 * Math.ceil(span / 0.45)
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
        if (j > 0 && i % 2 === 0)
          b.beam(i % 4 ? slate : edge, 0.04, pt(side, u, (j - 1) / steps), p)
        if (j === 0) {
          if (i) b.beam(ink, 0.09, pt(side, u - 2 / n, 0), p)
          b.box(red, p.x, p.y - 0.1, p.z * 0.81, 0.1, 0.11, 0.55)
        }
      }
    }
    const tip = pt(side, 1, 1)
    const peak = new V(x + side * (tip.x - x), tip.y, 0)
    const tail = peak.clone().add(new V(side * 0.34, 0.12, 0))
    b.beam(edge, 0.11, peak, tail)
    b.beam(edge, 0.085, tail, tail.clone().add(new V(side * 0.11, 0.2, 0)))
  }
  b.beam(edge, 0.13, pt(1, -1, 1), pt(1, 1, 1))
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

function arch(parent, gateLabel, material, scale = 1, isStonePaifang = false) {
  const b = parts(parent, material)
  const stone = isStonePaifang ? 0xc8c4ba : 0xc5b9a3
  const frame = isStonePaifang ? 0x8e897d : red
  const inner = 3.5 * scale,
    outer = 6.7 * scale
  for (const side of sides) {
    for (const offset of [inner, outer]) {
      const x = side * offset,
        h = (offset === inner ? 6.0 : 4.5) * scale
      b.box(stone, x, h * 0.5 - 0.6, 0, 0.6 * scale, h + 1.2, 0.64 * scale)
      for (const [hh, w, d, color] of [
        [-0.06, 1.36, 1.1, 0x7e7a70],
        [0.58, 1.12, 0.18, stone],
        [0.95, 0.94, 0.55, 0x989588],
        [1.24, 1.08, 0.13, stone],
        [h - 0.22, 0.86, 0.18, stone],
      ]) {
        b.box(color, x, hh * scale, 0, w * scale, d * scale, w * scale)
      }
      for (const face of sides) {
        b.box(
          0x87837c,
          x,
          2.3 * scale,
          face * 0.33 * scale,
          0.44 * scale,
          1.7 * scale,
          0.03,
        )
        for (let j = 0; j < 3; j++) {
          b.box(
            j === 1 ? frame : isStonePaifang ? 0x7c786e : ink,
            x,
            (h + j * 0.14) * scale,
            face * 0.14 * scale,
            (0.92 + j * 0.3) * scale,
            0.16 * scale,
            (0.66 + j * 0.2) * scale,
          )
        }
      }
    }
  }
  for (const index of [-1, 0, 1]) {
    const middle = !index
    const x = index * (inner + outer) * 0.5,
      h = (middle ? 5.25 : 3.75) * scale,
      w = middle ? inner * 2 : outer - inner
    for (const [dy, d, thick, color] of [
      [0, 0.72, 0.79, frame],
      [-0.64, 0.17, 0.54, frame],
      [-0.5, 0.1, 0.68, isStonePaifang ? stone : brass],
      [0.44, 0.13, 0.88, isStonePaifang ? 0x6f6c64 : ink],
      [0.57, 0.12, 0.98, isStonePaifang ? stone : brass],
      [0.95, 0.2, 1.26, frame],
    ]) {
      b.box(
        color,
        x,
        h + dy * scale,
        0,
        w + 0.18 * scale,
        d * scale,
        thick * scale,
      )
    }
    tiledRoof(
      parent,
      b,
      x,
      h + 1.1 * scale,
      w + (middle ? 1.9 : 1.1) * scale,
      (middle ? 1.45 : 1.08) * scale,
      (middle ? 1.25 : 0.98) * scale,
    )
  }
  if (gateLabel) {
    const pw = 4.2 * scale
    b.box(
      isStonePaifang ? 0x8f8a7d : 0xbb8f55,
      0,
      5.25 * scale,
      0,
      pw + 0.16,
      1.24 * scale,
      1.0 * scale,
    )
    inscription(
      parent,
      gateLabel,
      0,
      5.25 * scale,
      0.51 * scale,
      pw,
      1.1 * scale,
    )
  }
  if (!isStonePaifang) {
    for (const s of sides) {
      const x = 2.6 * scale * s
      b.beam(ink, 0.02, new V(x, 4.5 * scale, 0), new V(x, 4.15 * scale, 0))
      b.sphere(0xba3622, x, 3.8 * scale, 0, 0.27, 0.4, 0.27)
    }
  }
  b.finish()
}

// Authentic octagonal base + square shaft + 4-sided inscriptions + spire (Dianxi War Memorial)
function dianxiMemorial(parent, material) {
  const b = parts(parent, material),
    stone = 0xd2cbc0,
    granite = 0x868176
  b.piece(new T.CylinderGeometry(4.4, 4.8, 1.4, 8), granite, 0, 0.2, 0, 1, 1, 1)
  b.piece(new T.CylinderGeometry(3.8, 4.1, 0.6, 8), stone, 0, 1.2, 0, 1, 1, 1)
  for (const [y, w, h, c] of [
    [1.8, 3.6, 0.5, granite],
    [2.3, 3.2, 0.55, stone],
    [2.9, 2.7, 0.65, granite],
    [3.5, 2.9, 0.24, stone],
  ])
    b.box(c, 0, y, 0, w, h, w)
  // Square inscribed shaft
  b.box(stone, 0, 6.4, 0, 2.15, 5.7, 2.15)
  b.box(granite, 0, 6.4, 0, 1.05, 5.75, 2.22)
  b.box(granite, 0, 6.4, 0, 2.22, 5.75, 1.05)
  // Historically faithful 4-sided vertical stone inscriptions
  inscription(parent, '滇西抗战阵亡将士纪念碑', 0, 6.4, 1.13, 0.88, 5.4, true)
  const sideGrp = new T.Group()
  sideGrp.rotation.y = pi * 0.5
  parent.add(sideGrp)
  inscription(sideGrp, '陆军第八军阵亡将士碑', 0, 6.4, 1.13, 0.88, 5.4, true)
  // Triangular spire finial
  b.piece(
    new T.CylinderGeometry(0.18, 0.92, 4.2, 3),
    stone,
    0,
    11.35,
    0,
    1,
    1,
    1,
  )
  // Perimeter stone balustrade
  for (let i = 0; i < 8; i++) {
    const a = (i * pi) / 4
    const next = ((i + 1) * pi) / 4
    const r = 4.35
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r
    b.box(granite, x, 1.45, z, 0.26, 1.05, 0.26)
    b.sphere(stone, x, 2.05, z, 0.14, 0.16, 0.14)
    b.beam(
      stone,
      0.08,
      new V(x, 1.75, z),
      new V(Math.sin(next) * r, 1.75, Math.cos(next) * r),
    )
  }
  b.finish()
}

// Burmese Campaign Memorial (Anlan Pagoda, node/10722735483, height = 8.53 m)
function burmeseMemorial(parent, material, totalH = 8.53) {
  const b = parts(parent, material),
    stone = 0xb9b4a8,
    dark = 0x6f6c63
  b.box(dark, 0, 0.35, 0, 3.8, 1.0, 3.8)
  b.box(stone, 0, 1.2, 0, 2.9, 0.9, 2.9)
  b.box(dark, 0, 1.85, 0, 2.2, 0.45, 2.2)
  b.box(stone, 0, 4.6, 0, 1.35, 5.1, 1.35)
  inscription(parent, '缅甸战役阵亡将士碑', 0, 4.6, 0.69, 0.62, 4.7, true)
  b.piece(
    new T.CylinderGeometry(0.08, 0.72, totalH - 7.1, 4),
    stone,
    0,
    7.1 + (totalH - 7.1) * 0.5,
    0,
    1,
    1,
    1,
  )
  b.finish()
}

// Tang Jiyao Tomb (way/1031908315: circular bluestone mound r=10.1 m, h=5.8 m)
function tangTomb(parent, material, ashlarMat) {
  const b = parts(parent, material)
  const blueStone = 0x8e918e,
    lightStone = 0xc5c2b9,
    darkStone = 0x676a65
  const r = MONUMENTS.tomb.radius || 10.1
  // Circular paved plaza ring + low enclosing parapet
  b.piece(
    new T.CylinderGeometry(r + 2.8, r + 3.2, 0.5, 32),
    lightStone,
    0,
    -0.1,
    0,
    1,
    1,
    1,
  )
  b.piece(
    new T.CylinderGeometry(r, r + 0.4, 1.4, 32),
    darkStone,
    0,
    0.7,
    0,
    1,
    1,
    1,
  )
  // Traditional stepped circular hemispherical bluestone dome with ashlar courses
  const domeMat = ashlarMat.clone()
  domeMat.color = new T.Color(blueStone)
  domeMat.map = ashlarMat.map.clone()
  domeMat.map.needsUpdate = true
  domeMat.map.repeat.set(9, 3)
  const dome = new T.Mesh(
    new T.SphereGeometry(r - 0.5, 36, 18, 0, pi * 2, 0, pi * 0.48),
    domeMat,
  )
  dome.scale.set(1, 0.52, 1)
  dome.position.y = 1.0
  dome.castShadow = dome.receiveShadow = true
  parent.add(dome)
  // Stepped stone drum finial at dome crown
  b.piece(
    new T.CylinderGeometry(1.5, 2.0, 0.55, 16),
    lightStone,
    0,
    5.75,
    0,
    1,
    1,
    1,
  )
  b.piece(
    new T.CylinderGeometry(0.95, 1.25, 0.5, 16),
    darkStone,
    0,
    6.2,
    0,
    1,
    1,
    1,
  )
  // Concentric carved stone bands around the dome
  for (const ry of [1.35, 2.4, 3.6, 4.7]) {
    const rr =
      (r - 0.4) * Math.sqrt(Math.max(0.06, 1 - ((ry - 1.0) / 5.0) ** 2))
    const ring = new T.Mesh(new T.TorusGeometry(rr, 0.15, 8, 36), ashlarMat)
    ring.rotation.x = pi * 0.5
    ring.position.y = ry
    parent.add(ring)
  }
  // Carved stone balustrade with connected rails around terrace
  const nPosts = 24
  for (let i = 0; i < nPosts; i++) {
    const a = (i * pi * 2) / nPosts
    const na = ((i + 1) * pi * 2) / nPosts
    const skip = Math.abs(Math.sin(a * 0.5)) < 0.14
    const px = Math.sin(a) * (r + 1.8),
      pz = Math.cos(a) * (r + 1.8)
    b.box(lightStone, px, 0.72, pz, 0.34, 1.05, 0.34)
    b.sphere(lightStone, px, 1.32, pz, 0.18, 0.2, 0.18)
    if (!skip && Math.abs(Math.sin(na * 0.5)) >= 0.14) {
      const nx = Math.sin(na) * (r + 1.8),
        nz = Math.cos(na) * (r + 1.8)
      b.beam(lightStone, 0.085, new V(px, 1.02, pz), new V(nx, 1.02, nz))
      b.beam(darkStone, 0.07, new V(px, 0.58, pz), new V(nx, 0.58, nz))
    }
  }
  // Ceremonial stone stairway and carved tomb stele
  for (let s = 0; s < 5; s++)
    b.box(lightStone, 0, 0.25 + s * 0.2, r + 2.4 - s * 0.48, 3.6, 0.22, 0.55)
  b.box(darkStone, 0, 2.0, r + 0.1, 1.5, 2.9, 0.38)
  b.box(lightStone, 0, 3.55, r + 0.1, 1.85, 0.26, 0.58)
  inscription(parent, '唐继尧墓', 0, 2.05, r + 0.31, 1.08, 2.2, true)
  b.finish()
}

// Traditional Chinese pavilion (rectangular Luofeng Pavilion or octagonal memorial gazebo)
function pavilion(parent, p, material) {
  const b = parts(parent, material)
  const stone = 0xb8b2a6
  const pillarRed = 0x863222
  const r = (p.size || 8) * 0.5
  const h = p.kind === 'rect' ? 4.4 : 3.5
  const sidesN = p.kind === 'rect' ? 4 : 8
  // Deep stone plinth so pavilions ground cleanly on hillside slopes
  if (p.kind === 'rect') {
    b.box(stone, 0, -0.75, 0, (p.length || 10) + 0.8, 3.0, (p.width || 9) + 0.8)
    const hl = (p.length || 10) * 0.42,
      hw = (p.width || 9) * 0.42
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        b.piece(
          pipe,
          pillarRed,
          sx * hl,
          0.75 + h * 0.5,
          sz * hw,
          0.21,
          h,
          0.21,
        )
      }
    tiledRoof(
      parent,
      b,
      0,
      0.75 + h,
      (p.length || 10) + 1.4,
      (p.width || 9) * 0.62,
      1.9,
    )
    tiledRoof(
      parent,
      b,
      0,
      2.3 + h,
      (p.length || 10) * 0.72,
      (p.width || 9) * 0.44,
      1.65,
    )
    b.box(
      ink,
      0,
      0.7 + h,
      0,
      (p.length || 10) * 0.86,
      0.42,
      (p.width || 9) * 0.86,
    )
  } else {
    b.piece(
      new T.CylinderGeometry(r + 0.65, r + 1.05, 3.0, sidesN),
      stone,
      0,
      -0.75,
      0,
      1,
      1,
      1,
    )
    for (let i = 0; i < 8; i++) {
      const a = (i * pi) / 4
      const na = ((i + 1) * pi) / 4
      const x = Math.sin(a) * (r - 0.35),
        z = Math.cos(a) * (r - 0.35)
      b.piece(pipe, pillarRed, x, 0.75 + h * 0.5, z, 0.17, h, 0.17)
      // Bench railing
      if (i % 8 !== 0) {
        b.beam(
          pillarRed,
          0.08,
          new V(x, 1.25, z),
          new V(Math.sin(na) * (r - 0.35), 1.25, Math.cos(na) * (r - 0.35)),
        )
      }
    }
    // Swept octagonal tiled roof
    const roof = new T.Mesh(
      new T.ConeGeometry(r + 1.35, 2.6, 8),
      new T.MeshStandardMaterial({ color: slate, roughness: 0.68 }),
    )
    roof.position.y = 0.75 + h + 1.15
    roof.castShadow = roof.receiveShadow = true
    parent.add(roof)
    b.sphere(brass, 0, 0.75 + h + 2.55, 0, 0.24, 0.36, 0.24)
    // Interior memorial stele
    if (p.name.includes('碑')) {
      b.box(0x888479, 0, 1.9, 0, 0.9, 2.2, 0.28)
    }
  }
  b.finish()
}

// Extruded polygon helper for OSM buildings & Ming city wall
function extrudePoly(pts, baseY, h, color, mat, roofColor = null) {
  const shape = new T.Shape()
  pts.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z)
    else shape.lineTo(x, -z)
  })
  shape.closePath()
  const geo = new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false })
  geo.rotateX(-pi * 0.5)
  geo.translate(0, baseY, 0)
  geo.computeVertexNormals()
  const m = new T.Mesh(geo, mat)
  m.castShadow = m.receiveShadow = true
  if (color) {
    const c = new T.Color(color)
    const count = geo.attributes.position.count
    const arr = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      arr[i * 3] = c.r
      arr[i * 3 + 1] = c.g
      arr[i * 3 + 2] = c.b
    }
    geo.setAttribute('color', new T.BufferAttribute(arr, 3))
  }
  let roofGeo = null
  if (roofColor) {
    const rShape = new T.Shape()
    pts.forEach(([x, z], i) => {
      if (i === 0) rShape.moveTo(x, -z)
      else rShape.lineTo(x, -z)
    })
    rShape.closePath()
    roofGeo = new T.ExtrudeGeometry(rShape, {
      depth: 0.48,
      bevelEnabled: true,
      bevelThickness: 0.35,
      bevelSize: 0.45,
      bevelSegments: 2,
    })
    roofGeo.rotateX(-pi * 0.5)
    roofGeo.translate(0, baseY + h, 0)
    roofGeo.computeVertexNormals()
    const rc = new T.Color(roofColor)
    const rCount = roofGeo.attributes.position.count
    const rArr = new Float32Array(rCount * 3)
    for (let i = 0; i < rCount; i++) {
      rArr[i * 3] = rc.r
      rArr[i * 3 + 1] = rc.g
      rArr[i * 3 + 2] = rc.b
    }
    roofGeo.setAttribute('color', new T.BufferAttribute(rArr, 3))
  }
  return { wall: geo, roof: roofGeo }
}

// 42-Meter Kunming Zoo Ferris Wheel (OSM node/9509730390, height=42, capacity=112)
const enamel = 0xeddfc1,
  iron = 0x234953,
  axle = 0x92a3a1

function ferrisCabin(parent, color, metal, glass) {
  const b = parts(parent, metal)
  b.box(color, 0, -1.78, 0, 1.9, 0.65, 2.05)
  b.box(iron, 0, -2.1, 0, 1.82, 0.08, 1.94)
  b.box(enamel, 0, -1.46, 0, 1.98, 0.09, 2.12)
  b.box(color, 0, -0.25, 0, 2.02, 0.13, 2.16)
  b.box(iron, 0, -0.11, 0, 0.28, 0.24, 1.54)
  b.piece(pipe, axle, 0, 0, 0, 0.09, 2.68, 0.09, horizontal)
  for (const s of sides) {
    b.box(iron, s * 0.68, -1.58, 0, 0.38, 0.16, 1.82)
    b.box(enamel, 0, -1.26, s * 1.02, 1.94, 0.04, 0.06)
    for (const end of sides)
      b.box(enamel, s * 0.92, -0.9, end * 1.0, 0.075, 1.24, 0.07)
  }
  const win = new T.Mesh(new T.BoxGeometry(1.88, 1.08, 2.0), glass)
  win.position.y = -0.9
  parent.add(win)
  b.finish(false)
}

function ferris42m(parent, material) {
  const R = 17.6 // top reach ~22.8 + 17.6 + 1.4 = 41.8 m!
  const hubY = 22.8
  const metal = new T.MeshStandardMaterial({ metalness: 0.36, roughness: 0.34 })
  const glass = new T.MeshStandardMaterial({
    color: 0xacd6dc,
    transparent: true,
    opacity: 0.14,
    side: T.DoubleSide,
    roughness: 0.16,
    depthWrite: false,
  })
  const b = parts(parent, metal),
    stand = parts(parent, material)
  for (const s of sides) {
    for (const end of sides) {
      const foot = new V(s * 10.6, -hubY + 0.5, end * 4.9)
      stand.box(0x928e83, foot.x, -hubY - 0.1, foot.z, 3.0, 2.0, 3.0)
      b.box(iron, foot.x, -hubY + 0.95, foot.z, 1.6, 0.22, 1.55)
      b.beam(iron, 0.46, foot, new V(0, 0, end * 2.85))
      b.beam(
        0x43666d,
        0.2,
        foot.clone().add(new V(-s * 1.0, 0, 0)),
        new V(0, -1.5, end * 2.85),
      )
    }
    b.beam(
      iron,
      0.22,
      new V(10.3, -hubY + 1.2, s * 4.8),
      new V(-10.3, -hubY + 1.2, s * 4.8),
    )
    b.piece(pipe, brass, 0, 0, s * 3.05, 1.15, 0.38, 1.15, horizontal)
    b.piece(pipe, red, 0, 0, s * 3.3, 0.88, 0.24, 0.88, horizontal)
    b.sphere(enamel, 0, 0, s * 3.45, 0.45, 0.45, 0.15)
  }
  b.piece(pipe, axle, 0, 0, 0, 0.72, 6.2, 0.72, horizontal)
  stand.box(0xbab09d, 0, -hubY + 0.15, 0, 14.5, 2.1, 6.2)
  for (let i = 0; i < 6; i++)
    stand.box(
      0xa29f98,
      0,
      -hubY + 0.9 - i * 0.18,
      3.3 + i * 0.42,
      6.2,
      0.35,
      0.44,
    )
  b.finish()
  stand.finish()

  const rim = group(parent)
  const frame = parts(rim, metal)
  const pt = (a, r, z) => new V(Math.sin(a) * r, -Math.cos(a) * r, z)
  const segs = 56
  const cabinCount = 28 // capacity 28 * 4 = 112 (matches OSM capacity=112!)
  for (let j = 0; j < segs; j++) {
    const a = (j * pi * 2) / segs,
      next = a + (pi * 2) / segs
    for (const s of sides) {
      const z = s * 1.65
      const outer = pt(a, R, z),
        inner = pt(a, R - 0.85, z)
      frame.beam(red, 0.125, outer, pt(next, R, z))
      frame.beam(enamel, 0.075, inner, pt(next, R - 0.85, z))
      frame.beam(enamel, 0.055, inner, outer)
      if (j % 2 === 0) {
        frame.beam(enamel, 0.095, pt(a, 1.3, z), inner)
        frame.beam(axle, 0.048, pt(a + 0.22, 1.2, -z), inner)
        frame.beam(
          enamel,
          0.085,
          pt(a, R * 0.4, z),
          pt(a + (pi * 2) / 14, R * 0.4, z),
        )
        frame.sphere(brass, ...pt(a, R, z * 1.04), 0.19, 0.19, 0.11)
      }
    }
    if (j % 2 === 0) frame.beam(axle, 0.095, pt(a, R, -1.7), pt(a, R, 1.7))
  }
  frame.finish()

  const colors = [0x954032, 0x39726c, 0xcca14b, 0x2f526b]
  const templates = colors.map((color) => {
    const t = new T.Group()
    ferrisCabin(t, color, metal, glass)
    return t
  })
  const cars = Array.from({ length: cabinCount }, (_, j) => {
    const car = templates[j % 4].clone()
    rim.add(car)
    car.position.copy(pt((j * pi * 2) / cabinCount, R, 0))
    return car
  })
  return (angle) => {
    rim.rotation.z = angle
    cars.forEach((car) => (car.rotation.z = -angle))
    const rad = Math.sin(angle) >= -0.05 ? 1 : -1
    const pos = cars[0].localToWorld(new V(rad * 0.62, -0.74, 0))
    const out = cars[0]
      .localToWorld(new V(rad * 0.62 + rad * 1.64, -0.74, -1.14))
      .sub(pos)
      .normalize()
    return { pos, lookDir: out }
  }
}

// Playable Swing Carousel / Hurricane Chairs (OSM node/9509730397)
function swingCarousel(parent, material) {
  const metal = new T.MeshStandardMaterial({ metalness: 0.42, roughness: 0.35 })
  const b = parts(parent, metal),
    stand = parts(parent, material)
  stand.piece(
    new T.CylinderGeometry(7.2, 7.6, 0.7, 24),
    0xa8a39a,
    0,
    0.15,
    0,
    1,
    1,
    1,
  )
  b.piece(
    new T.CylinderGeometry(1.15, 1.55, 10.6, 16),
    enamel,
    0,
    5.8,
    0,
    1,
    1,
    1,
  )
  b.piece(new T.CylinderGeometry(1.3, 1.3, 0.65, 16), brass, 0, 1.0, 0, 1, 1, 1)
  b.finish()
  stand.finish()

  const crown = group(parent, 0, 10.9, 0)
  const canopy = new T.Mesh(
    new T.ConeGeometry(6.6, 2.3, 16),
    new T.MeshStandardMaterial({ color: 0xb14232, roughness: 0.5 }),
  )
  canopy.position.y = 1.15
  canopy.castShadow = true
  crown.add(canopy)
  const trim = new T.Mesh(
    new T.TorusGeometry(6.5, 0.22, 10, 32),
    new T.MeshStandardMaterial({
      color: brass,
      metalness: 0.5,
      roughness: 0.32,
    }),
  )
  trim.rotation.x = pi * 0.5
  crown.add(trim)

  const chairCount = 16
  const chainMat = new T.MeshStandardMaterial({
    color: 0x444c4d,
    metalness: 0.65,
    roughness: 0.38,
  })
  const chairColors = [0x3b7285, 0xd8a346, 0xa84336, 0x3b7a62]
  const pivots = []
  for (let i = 0; i < chairCount; i++) {
    const a = (i * pi * 2) / chairCount
    const pivot = group(crown, Math.sin(a) * 5.7, -0.05, Math.cos(a) * 5.7)
    pivot.rotation.y = a
    const chain = new T.Mesh(
      new T.CylinderGeometry(0.03, 0.03, 5.8, 6),
      chainMat,
    )
    chain.position.y = -2.9
    pivot.add(chain)
    const seat = new T.Mesh(
      new T.BoxGeometry(0.75, 0.22, 0.62),
      new T.MeshStandardMaterial({
        color: chairColors[i % 4],
        roughness: 0.55,
      }),
    )
    seat.position.y = -5.85
    pivot.add(seat)
    const back = new T.Mesh(
      new T.BoxGeometry(0.75, 0.72, 0.14),
      new T.MeshStandardMaterial({
        color: chairColors[i % 4],
        roughness: 0.55,
      }),
    )
    back.position.set(0, -5.5, -0.28)
    pivot.add(back)
    pivots.push(pivot)
  }
  return (angle, speedFactor = 1) => {
    crown.rotation.y = angle
    crown.rotation.z = 0.14 * Math.sin(angle * 0.35) * Math.min(1, speedFactor)
    const swingOut = 0.48 + 0.26 * Math.min(1.5, speedFactor)
    pivots.forEach((pv) => (pv.rotation.x = -swingOut))
    const pos = pivots[0].localToWorld(new V(0, -4.9, 0.25))
    const ahead = pivots[0].localToWorld(new V(1.0, -4.9, 0.25))
    return { pos, tangent: ahead.sub(pos).normalize() }
  }
}

// Animated classic carousel (context ride)
function miniCarousel(parent) {
  const base = new T.Mesh(
    new T.CylinderGeometry(4.8, 5.1, 0.45, 20),
    new T.MeshStandardMaterial({ color: 0xd9d2c3, roughness: 0.78 }),
  )
  base.position.y = 0.22
  parent.add(base)
  const spin = group(parent, 0, 0.45, 0)
  const pole = new T.Mesh(
    new T.CylinderGeometry(0.65, 0.75, 4.4, 14),
    new T.MeshStandardMaterial({
      color: brass,
      metalness: 0.4,
      roughness: 0.35,
    }),
  )
  pole.position.y = 2.2
  spin.add(pole)
  const roof = new T.Mesh(
    new T.ConeGeometry(5.1, 1.9, 16),
    new T.MeshStandardMaterial({ color: 0x38697c, roughness: 0.52 }),
  )
  roof.position.y = 5.1
  roof.castShadow = true
  spin.add(roof)
  const horses = []
  for (let i = 0; i < 8; i++) {
    const a = (i * pi * 2) / 8
    const p = new T.Mesh(
      new T.CylinderGeometry(0.05, 0.05, 4.1, 6),
      new T.MeshStandardMaterial({ color: brass, metalness: 0.55 }),
    )
    p.position.set(Math.sin(a) * 3.4, 2.05, Math.cos(a) * 3.4)
    spin.add(p)
    const h = new T.Mesh(
      new T.BoxGeometry(0.45, 0.5, 1.0),
      new T.MeshStandardMaterial({ color: i % 2 ? 0xede6d9 : 0x9b5742 }),
    )
    h.position.set(Math.sin(a) * 3.4, 1.5, Math.cos(a) * 3.4)
    h.rotation.y = a + pi * 0.5
    spin.add(h)
    horses.push(h)
  }
  return (t) => {
    spin.rotation.y = t * 0.55
    horses.forEach(
      (h, i) => (h.position.y = 1.45 + 0.35 * Math.sin(t * 2.2 + i)),
    )
  }
}

// Waterfowl Pond (way/1137593401) with animated GLSL water, ashlar curb, reed islet & S-neck swans
function buildPond(scene, clock, ashlarMat) {
  const pts = WATER.pond.pts
  const yW = LEVELS.pondWater
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
  const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length
  const shape = new T.Shape()
  pts.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z)
    else shape.lineTo(x, -z)
  })
  shape.closePath()
  const waterGeo = new T.ShapeGeometry(shape, 1)
  waterGeo.rotateX(-pi * 0.5)
  const wMat = waterMaterial(clock, [cx, cz], 0xe5e9e6, 0.0115)
  const water = new T.Mesh(waterGeo, wMat)
  water.position.y = yW
  scene.add(water)

  // Bank coping curb stones with ashlar masonry texture
  const curbParts = []
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i],
      [bx, bz] = pts[(i + 1) % pts.length]
    const len = Math.hypot(bx - ax, bz - az)
    const box = new T.BoxGeometry(len + 0.25, 0.85, 0.6)
    box.rotateY(-Math.atan2(bz - az, bx - ax))
    box.translate((ax + bx) * 0.5, yW + 0.16, (az + bz) * 0.5)
    curbParts.push(box)
  }
  const curbMesh = new T.Mesh(mergeGeometries(curbParts), ashlarMat)
  curbMesh.castShadow = curbMesh.receiveShadow = true
  scene.add(curbMesh)
  curbParts.forEach((g) => g.dispose())

  // Natural rocky/grassy islet + lush shoreline reeds
  const mound = new T.Mesh(
    new T.SphereGeometry(5.2, 20, 10, 0, pi * 2, 0, pi * 0.52),
    new T.MeshStandardMaterial({ color: 0x566c3e, roughness: 0.96 }),
  )
  mound.scale.set(1.15, 0.34, 0.9)
  mound.position.set(cx, yW - 0.14, cz)
  mound.receiveShadow = true
  scene.add(mound)
  const rockMat = new T.MeshStandardMaterial({
    color: 0x868176,
    roughness: 0.94,
  })
  const reedMat = new T.MeshStandardMaterial({
    color: 0x456433,
    roughness: 0.9,
    side: T.DoubleSide,
  })
  const plumeMat = new T.MeshStandardMaterial({
    color: 0x8e6b44,
    roughness: 0.95,
  })
  const reedParts = []
  const plumeParts = []
  for (let i = 0; i < 12; i++) {
    const a = (i * pi * 2) / 12 + 0.18
    const rk = new T.Mesh(
      new T.DodecahedronGeometry(0.75 + (i % 3) * 0.28, 1),
      rockMat,
    )
    rk.scale.set(1.25, 0.56, 0.95)
    rk.position.set(cx + Math.cos(a) * 5.75, yW + 0.08, cz + Math.sin(a) * 4.55)
    rk.rotation.set(0.1 * (i % 3), a, 0.08)
    scene.add(rk)
    // tall reed tufts framing the water's edge
    for (let r = 0; r < 8; r++) {
      const ra = a + (r - 3.5) * 0.11
      const h = 1.05 + (r % 4) * 0.26
      const bx = cx + Math.cos(ra) * (5.95 + (r % 2) * 0.35)
      const bz = cz + Math.sin(ra) * (4.7 + (r % 2) * 0.3)
      const blade = new T.PlaneGeometry(0.1, h)
      blade.translate(0, h * 0.5, 0)
      blade.rotateZ((r - 3.5) * 0.075)
      blade.rotateY(ra + r * 0.7)
      blade.translate(bx, yW - 0.08, bz)
      reedParts.push(blade)
      if (r % 3 === 0) {
        const tip = new T.CylinderGeometry(0.036, 0.032, 0.24, 5)
        tip.translate(0, h * 0.96, 0)
        tip.rotateZ((r - 3.5) * 0.075)
        tip.translate(bx, yW - 0.08, bz)
        plumeParts.push(tip)
      }
    }
  }
  // accent boulders on top of islet for natural silhouette
  for (const [ox, oz, sc] of [
    [-1.6, -0.4, 0.95],
    [1.8, 0.6, 0.75],
    [0.2, -1.2, 0.65],
  ]) {
    const cap = new T.Mesh(new T.DodecahedronGeometry(sc, 1), rockMat)
    cap.scale.set(1.3, 0.62, 1.0)
    cap.position.set(cx + ox, yW + 1.48, cz + oz)
    cap.rotation.y = ox * 1.4
    cap.castShadow = cap.receiveShadow = true
    scene.add(cap)
  }
  const reeds = new T.Mesh(mergeGeometries(reedParts), reedMat)
  reeds.castShadow = true
  scene.add(reeds)
  reedParts.forEach((g) => g.dispose())
  const plumes = new T.Mesh(mergeGeometries(plumeParts), plumeMat)
  scene.add(plumes)
  plumeParts.forEach((g) => g.dispose())

  // Graceful white swans with curved S-necks & folded wings
  const swans = []
  const swanWhite = new T.MeshStandardMaterial({
    color: 0xf6f2ea,
    roughness: 0.55,
  })
  const beak = new T.MeshStandardMaterial({ color: 0xd0762e, roughness: 0.55 })
  const neckGeo = new T.TubeGeometry(
    new T.CatmullRomCurve3([
      new V(0, 0.22, 0.26),
      new V(0, 0.36, 0.46),
      new V(0, 0.62, 0.36),
      new V(0, 0.72, 0.46),
    ]),
    12,
    0.055,
    8,
  )
  for (let i = 0; i < 6; i++) {
    const s = new T.Group()
    const body = new T.Mesh(new T.SphereGeometry(0.32, 12, 8), swanWhite)
    body.scale.set(0.76, 0.52, 1.38)
    body.position.y = 0.12
    for (const side of [-1, 1]) {
      const wing = new T.Mesh(new T.SphereGeometry(0.24, 10, 7), swanWhite)
      wing.scale.set(0.38, 0.56, 1.25)
      wing.position.set(side * 0.19, 0.22, -0.06)
      wing.rotation.x = -0.15
      s.add(wing)
    }
    const neck = new T.Mesh(neckGeo, swanWhite)
    const head = new T.Mesh(new T.SphereGeometry(0.085, 8, 6), swanWhite)
    head.position.set(0, 0.73, 0.47)
    const bill = new T.Mesh(new T.ConeGeometry(0.032, 0.14, 6), beak)
    bill.rotation.x = pi * 0.52
    bill.position.set(0, 0.71, 0.57)
    s.add(body, neck, head, bill)
    scene.add(s)
    swans.push({
      mesh: s,
      phase: (i * pi * 2) / 6,
      rX: 9.5 + (i % 3) * 3.8,
      rZ: 7.2 + (i % 2) * 3.5,
      speed: 0.14 + (i % 3) * 0.03,
    })
  }
  const update = (time) => {
    for (const sw of swans) {
      const a = time * sw.speed + sw.phase
      const x = cx + Math.cos(a) * sw.rX
      const z = cz + Math.sin(a) * sw.rZ
      sw.mesh.position.set(
        x,
        yW + 0.02 + 0.015 * Math.sin(time * 2.1 + sw.phase),
        z,
      )
      sw.mesh.rotation.y = Math.atan2(-Math.sin(a) * sw.rX, Math.cos(a) * sw.rZ)
    }
  }
  update.waterMat = wMat
  return update
}

// Fix wall UV scaling so facade textures repeat sensibly in metres (8 m wide x wall height)
function makeWallGeo(pts, baseY, h) {
  const pos = [],
    uv = [],
    idx = []
  let dist = 0
  const n = pts.length
  for (let i = 0; i <= n; i++) {
    const [x, z] = pts[i % n]
    if (i > 0) {
      const [px, pz] = pts[i - 1]
      dist += Math.hypot(x - px, z - pz)
    }
    pos.push(x, baseY, z, x, baseY + h, z)
    uv.push(dist / 8.0, 0, dist / 8.0, 1)
    if (i < n) {
      const k = i * 2
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// Create gently pitched hipped roof cap matching OSM footprint
function makeRoofGeo(pts, topY, pitchH = 1.65) {
  const shape = new T.Shape()
  pts.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z)
    else shape.lineTo(x, -z)
  })
  shape.closePath()
  const geo = new T.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: pitchH * 0.62,
    bevelSize: 0.42,
    bevelSegments: 1,
  })
  geo.rotateX(-pi * 0.5)
  geo.translate(0, topY, 0)
  geo.computeVertexNormals()
  const p = geo.attributes.position
  const n = geo.attributes.normal
  const uv = geo.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i)),
      az = Math.abs(n.getZ(i))
    if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i) / 7.5, p.getZ(i) / 7.5)
    else if (ax >= az) uv.setXY(i, p.getZ(i) / 7.5, p.getY(i) / 3.5)
    else uv.setXY(i, p.getX(i) / 7.5, p.getY(i) / 3.5)
  }
  return geo
}

export function buildArchitecture(scene, height, clock = { value: 0 }) {
  const material = weathered()
  const ashlarTex = ashlarStone()
  ashlarTex.repeat.set(2, 2)
  const ashlarMat = new T.MeshStandardMaterial({
    map: ashlarTex,
    bumpMap: ashlarTex,
    bumpScale: 0.045,
    roughness: 0.9,
  })
  const tileTex = tileRoofTex()
  const roofMat = new T.MeshStandardMaterial({
    map: tileTex,
    bumpMap: tileTex,
    bumpScale: 0.04,
    roughness: 0.72,
    side: T.DoubleSide,
  })

  buildEntrance(scene, parts, material, ashlarMat)

  // 2. North Gate (北门, node/11597420167)
  const ng = MONUMENTS.gates.north
  const northGate = group(scene, ng.pos[0], height(...ng.pos), ng.pos[1])
  northGate.rotation.y = -ng.rot
  arch(northGate, '昆明动物园', material, 0.9, false)

  // 3. Three Stone Archways (圆通山石牌坊, nodes 10722735484/85/86)
  for (const pf of MONUMENTS.paifangs) {
    const g = group(scene, pf.pos[0], height(...pf.pos), pf.pos[1])
    g.rotation.y = pf.rot
    arch(g, pf.label === '南牌坊' ? '圆通山' : '', ashlarMat, 0.88, true)
  }

  // 4. Dianxi War Memorial (way/735379431) & Plaza
  const dm = MONUMENTS.dianxi.center
  const dmBase = group(scene, dm[0], LEVELS.dianxi, dm[1])
  dianxiMemorial(dmBase, ashlarMat)

  // 5. Burmese Campaign Memorial (node/10722735483, h=8.53 m)
  const bm = MONUMENTS.burmese.pos
  const bmBase = group(scene, bm[0], height(...bm), bm[1])
  burmeseMemorial(bmBase, ashlarMat, MONUMENTS.burmese.height)

  // 6. Tang Jiyao Tomb (way/1031908315, r=10.1 m, h=5.8 m) — face entrance toward WSW visitor stop
  const tb = MONUMENTS.tomb.center
  const tombBase = group(scene, tb[0], LEVELS.tomb, tb[1])
  tombBase.rotation.y = -1.15
  tangTomb(tombBase, material, ashlarMat)

  // 7. Historic Pavilions (8 OSM footprints)
  for (const p of MONUMENTS.pavilions) {
    const pg = group(scene, p.center[0], height(...p.center), p.center[1])
    pg.rotation.y = -p.rot
    pavilion(pg, p, material)
  }

  // 8. Asian Elephant Shelter Pavilion inside way/1137593406
  habitatDetails(scene, parts, material)

  // 9. 42-Meter Ferris Wheel (node/9509730390)
  const fw = RIDES.ferris
  const fwBase = group(scene, fw.pos[0], LEVELS.ferris + 22.8, fw.pos[1])
  fwBase.rotation.y = -fw.rot + 0.35
  const spinWheel = ferris42m(fwBase, material)

  // 10. Playable Swing Carousel (node/9509730397)
  const sw = RIDES.swing
  const swBase = group(scene, sw.pos[0], LEVELS.swing, sw.pos[1])
  const spinSwing = swingCarousel(swBase, material)

  // 11. Context Carousels
  const updateCarousels = RIDES.carousels.map((c) => {
    const cg = group(scene, c.pos[0], height(...c.pos), c.pos[1])
    return miniCarousel(cg)
  })

  // 12. Waterfowl Pond (way/1137593401)
  const updatePond = buildPond(scene, clock, ashlarMat)

  // 13. Textured OSM context buildings grouped by facade style + pitched clay-tile roofs
  const styleGroups = new Map()
  const roofGeos = []
  for (const b of BUILDINGS) {
    const minY = Math.min(...b.pts.map(([x, z]) => height(x, z))) - 0.8
    const style = b.style || 'park'
    if (b.id === 1137593417)
      primateFront(scene, b.pts, minY + b.h + 0.8, parts, material)
    if (!styleGroups.has(style)) styleGroups.set(style, [])
    styleGroups.get(style).push(makeWallGeo(b.pts, minY, b.h + 0.8))
    roofGeos.push(
      makeRoofGeo(b.pts, minY + b.h + 0.8, style === 'theatre' ? 2.1 : 1.35),
    )
  }
  for (const [style, geos] of styleGroups.entries()) {
    const wallTex = parkFacade(style)
    const wallMat = new T.MeshStandardMaterial({
      map: wallTex,
      bumpMap: wallTex,
      bumpScale: 0.025,
      roughness: 0.86,
      side: T.DoubleSide,
    })
    const m = new T.Mesh(mergeGeometries(geos), wallMat)
    m.castShadow = m.receiveShadow = true
    scene.add(m)
    geos.forEach((g) => g.dispose())
  }
  if (roofGeos.length) {
    const rm = new T.Mesh(mergeGeometries(roofGeos), roofMat)
    rm.castShadow = rm.receiveShadow = true
    scene.add(rm)
    roofGeos.forEach((g) => g.dispose())
  }

  // Ming Dynasty City Wall remnant (way/733269575) with ashlar masonry
  const cwMin =
    Math.min(...MONUMENTS.city_wall.pts.map(([x, z]) => height(x, z))) - 0.9
  const cwWall = extrudePoly(
    MONUMENTS.city_wall.pts,
    cwMin,
    6.0,
    0x867f73,
    null,
    0x6f695f,
  )
  const cwMesh = new T.Mesh(cwWall.wall, ashlarMat)
  cwMesh.castShadow = cwMesh.receiveShadow = true
  scene.add(cwMesh)
  if (cwWall.roof) {
    const cwr = new T.Mesh(cwWall.roof, ashlarMat)
    cwr.castShadow = cwr.receiveShadow = true
    scene.add(cwr)
  }

  // Bird Aviary airy wire dome frame (way/1137593426)
  const avPts = ENCLOSURES.aviary.pts
  const avX = avPts.reduce((s, p) => s + p[0], 0) / avPts.length
  const avZ = avPts.reduce((s, p) => s + p[1], 0) / avPts.length
  const avDome = new T.Mesh(
    new T.SphereGeometry(18, 18, 9, 0, pi * 2, 0, pi * 0.45),
    new T.MeshStandardMaterial({
      color: 0x3f544e,
      wireframe: true,
      transparent: true,
      opacity: 0.48,
    }),
  )
  avDome.scale.set(1.15, 0.75, 1.35)
  avDome.position.set(avX, height(avX, avZ), avZ)
  scene.add(avDome)

  return {
    spinWheel,
    spinSwing,
    waterMat: updatePond.waterMat,
    update(time) {
      updatePond(time)
      updateCarousels.forEach((fn) => fn(time))
    },
  }
}
