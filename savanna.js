// Local axes: Y is up, Z points towards the nose. All lengths are metres.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sculpt } from './wildlife-sculpt.js'

const V = T.Vector3
const sides = [-1, 1]
const { sin, cos, PI } = Math
const colors = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.84,
})
const eye = 0x1f1611
const cream = 0xffefcf
const coats = new Map()

// Bake a repeatable coat into a texture once. Fine strokes survive in the
// closest mip level, while broad markings stay legible across the enclosure.
function coat(key, draw) {
  if (coats.has(key)) return coats.get(key)
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')
  let seed = 903
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  draw(ctx, random)
  const pixels = ctx.getImageData(0, 0, 512, 512)
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      const i = (y * 512 + x) * 4
      const noise = (random() - 0.5) * 22
      for (let k = 0; k < 3; k++) pixels.data[i + k] += noise
    }
  ctx.putImageData(pixels, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  coats.set(key, tex)
  return tex
}

// Coherent irregular polygons with a narrow buff network between patches.
// Seed centres repeat at the edges, avoiding a visible seam on the neck.
export function giraffeHide() {
  return coat('reticulated', (ctx, random) => {
    const n = 9
    const points = Array.from({ length: n * n }, () => [
      0.07 + 0.86 * random(),
      0.07 + 0.86 * random(),
      0.78 + random() * 0.39,
    ])
    const tile = ctx.createImageData(512, 512)
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        const a =
          (x * n) / 512 +
          0.04 * sin((y * PI) / 32) +
          0.015 * cos(((x + y) * PI) / 8)
        const b =
          (y * n) / 512 +
          0.035 * cos((x * PI) / 32) +
          0.01 * sin(((x - y) * PI) / 8)
        const u = Math.floor(a),
          v = Math.floor(b)
        let d1 = Infinity,
          d2 = Infinity,
          shade = 1
        for (let i = u - 1; i <= u + 1; i++)
          for (let j = v - 1; j <= v + 1; j++) {
            const p = points[((i + n) % n) + ((j + n) % n) * n]
            const d = (i + p[0] - a) ** 2 + (j + p[1] - b) ** 2
            if (d < d1) {
              d2 = d1
              d1 = d
              shade = p[2]
            } else if (d < d2) d2 = d
          }
        const gap = Math.sqrt(d2) - Math.sqrt(d1)
        const t = T.MathUtils.smoothstep(
          gap + 0.028 * (random() - 0.5),
          0.075,
          0.162,
        )
        shade *= 1 + 0.12 * Math.sqrt(d1)
        const k = (y * 512 + x) * 4
        tile.data[k] = 239 + (143 * shade - 239) * t
        tile.data[k + 1] = 201 + (76 * shade - 201) * t
        tile.data[k + 2] = 133 + (36 * shade - 133) * t
        tile.data[k + 3] = 255
      }
    ctx.putImageData(tile, 0, 0)
  })
}

// Offset neighbouring strokes in the growth direction so patches retain
// fine broken edges in close views. The same maps are shared by both cats.
function catCoat(tiger, face = false) {
  return coat((tiger ? 'tiger' : 'lion') + (face ? '-mask' : ''), (ctx, r) => {
    const base = ctx.createLinearGradient(0, 0, 0, 512)
    base.addColorStop(0, tiger ? '#a49884' : '#a17e61')
    base.addColorStop(0.46, tiger ? '#e2daca' : '#e2ceb6')
    base.addColorStop(1, '#fffcf5')
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 512, 512)
    if (tiger && !face) {
      // Irregular branching stripes, narrowing into the white belly.
      for (let x = -20; x < 530; x += 16 + 16 * r()) {
        const h = 223 + 223 * r(),
          bend = r() * 48 - 24
        const w = 4 + 10 * r(),
          a = r() * PI * 2
        ctx.fillStyle = r() > 0.25 ? '#292829' : '#49433b'
        const at = (t) =>
          x + bend * t + 12 * sin(5 * t + a) + 3 * sin(12 * t + a)
        const stripe = (start, end, fork) => {
          ctx.beginPath()
          for (const side of sides) {
            for (let j = 0; j <= 56; j++) {
              const u = side < 0 ? j / 56 : 1 - j / 56
              const t = start + (end - start) * u
              const thickness = w * (1 - u ** 2) * (fork ? 0.39 : 0.73)
              ctx.lineTo(
                at(t) + fork * sin(2.4 * u) + side * thickness + r() * 2,
                h * t,
              )
            }
          }
          ctx.fill()
        }
        stripe(0, 1, 0)
        if (r() > 0.34) stripe(0.29 + 0.13 * r(), 0.95, 10 + 13 * r())
      }
    }
    if (face) {
      // Side projection from the bridge of the nose to the ears.
      if (tiger) {
        ctx.fillStyle = '#322f29'
        for (let j = 0; j < 6; j++) {
          const x = 82 + j * 53,
            y = 40 + 32 * j
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.bezierCurveTo(x + 36, y + 62, x - 23, y + 73, x + 95, y + 133)
          ctx.quadraticCurveTo(x + 29, y + 72, x + 28, y - 23)
          ctx.fill()
        }
      }
      const socket = ctx.createRadialGradient(136, 172, 8, 136, 172, 80)
      socket.addColorStop(0, '#42342f')
      socket.addColorStop(1, '#51413500')
      ctx.fillStyle = socket
      ctx.fillRect(0, 0, 512, 512)
    }
    ctx.lineWidth = 1.2
    for (let j = 0; j < 52000; j++) {
      const x = r() * 512,
        y = r() * 512
      ctx.strokeStyle = r() > 0.47 ? '#3b231b3a' : '#ffecd72c'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - r() * 6, y + 2 + r() * 7)
      ctx.stroke()
    }
  })
}

// Curve each clump over the nape and let the tips fall under gravity.
// Three pairs of vertices per lock keep the silhouette fine in one draw call.
function maneFur(parent) {
  const pos = [],
    rgb = [],
    indices = []
  let state = 931
  const r = () => (state = (state * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 2800; i++) {
    const a = r() * PI * 2,
      h = cos(a),
      w = sin(a)
    const t = 2 * r() - 1,
      rad = Math.sqrt(1 - t * t)
    const x = 0.366 * w * rad,
      y = 0.39 * h * rad,
      z = 0.32 * t
    const warm = (0.39 + 0.36 * h + 0.28 * r()) * (0.65 + 0.55 * r())
    const col = new T.Color(0x35211a).lerp(new T.Color(0xba7843), warm)
    const length = 0.65 + 0.65 * r(),
      width = 0.004 + 0.019 * r()
    const curl = r() * 0.05 - 0.025
    const k = pos.length / 3
    for (let j = 0; j < 3; j++) {
      const u = j / 2
      const span = width * (1 - 0.99 * u * u)
      const push = 0.066 * sin(2.47 * u) + 0.025 * u
      const shade = 0.53 + 0.51 * u
      for (const sign of sides) {
        pos.push(
          x + w * push + h * span * sign + curl * u,
          0.845 +
            y +
            h * push -
            u * u * length * (0.101 - 0.058 * h) -
            w * span * sign,
          0.637 + z + t * push - 0.128 * u * length + span * sign * t,
        )
        rgb.push(col.r * shade, col.g * shade, col.b * shade)
      }
      const b = k + 2 * j
      if (j) indices.push(b - 2, b - 1, b, b - 1, b + 1, b)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const fur = new T.Mesh(
    geo,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
  )
  fur.receiveShadow = true
  parent.add(fur)
}

function pivot(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

// Merge all fixed details of one moving bone by material. This keeps ears,
// toes and whiskers from spawning a separate draw call for every component.
function batch(parent, material = colors, uvMap = null) {
  const parts = []
  function add(geo, color) {
    const pos = geo.attributes.position
    const rgb = new T.Color(color),
      values = []
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i)
      const shade =
        geo.attributes.color?.getX(i) ??
        0.87 + 0.13 * geo.attributes.normal.getY(i)
      values.push(rgb.r * shade, rgb.g * shade, rgb.b * shade)
      if (uvMap) geo.attributes.uv.setXY(i, ...uvMap(x, y, z))
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(values, 3))
    parts.push(geo)
  }
  function oval(color, x, y, z, w, h, l, rx = 0, rz = 0, ry = 0) {
    const geo = new T.SphereGeometry(1, 14, 10).scale(w, h, l)
    geo.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z)
    add(geo, color)
  }
  function strand(color, points, radius) {
    const path = new T.CatmullRomCurve3(points.map((p) => new V(...p)))
    add(
      new T.TubeGeometry(
        path,
        Math.max(5, points.length * 2),
        radius,
        5,
        false,
      ),
      color,
    )
  }
  function taper(color, a, b, start, end = 0.001) {
    const v = new V(...a),
      w = new V(...b),
      mid = v.clone().lerp(w, 0.5)
    const geo = new T.CylinderGeometry(end, start, v.distanceTo(w), 9)
    geo.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new V(0, 1, 0),
        w.sub(v).normalize(),
      ),
    )
    add(geo.translate(...mid), color)
  }
  // Continuous elliptical cross sections, including tapered joints.
  function profile(color, levels, segments = 18) {
    const positions = [],
      uv = [],
      idx = []
    const n = segments
    for (let i = 0; i < levels.length; i++) {
      const [x, y, z, w, r] = levels[i]
      for (let j = 0; j < n; j++) {
        const a = (j * PI * 2) / n
        positions.push(x + cos(a) * w, y, z + sin(a) * r)
        uv.push(j / n, y)
        if (i) {
          const k = (i - 1) * n + j,
            m = (i - 1) * n + ((j + 1) % n)
          idx.push(k, k + n, m, m, k + n, m + n)
        }
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    add(geo, color)
  }
  function muscles(name, volumes, smooth, resolution, tint) {
    const geo = sculpt(name, material, volumes, smooth, resolution).clone()
    add(geo, 0xffffff)
    if (tint) {
      const { position: p, color: c } = geo.attributes
      const hue = new T.Color()
      for (let i = 0; i < p.count; i++) {
        tint(hue, p.getX(i), p.getY(i), p.getZ(i))
        c.setXYZ(i, c.getX(i) * hue.r, c.getY(i) * hue.g, c.getZ(i) * hue.b)
      }
    }
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    for (const p of parts) p.dispose()
    return mesh
  }
  return { oval, strand, taper, muscles, profile, finish }
}

const smooth = T.MathUtils.smoothstep
const shadowFur = new T.Color(0x2b221e)
const eyeSurface = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.21,
})

// A single local pivot constricts both apertures vertically, leaving the dark
// inner corners on the skull. Lids close faster than they reopen.
function eyes(head, x, y, z, r, iris, angle) {
  const axis = pivot(head, 0, y, 0)
  const glass = batch(axis, eyeSurface)
  for (const side of sides) {
    const a = side * angle
    const at = (offset, vertical, w, h, d, color) =>
      glass.oval(
        color,
        side * x + sin(a) * r * offset,
        r * vertical,
        z + cos(a) * r * offset,
        r * w,
        r * h,
        r * d,
        0,
        side * 0.09,
        a,
      )
    at(0, 0, 1, 0.59, 0.45, eye)
    at(0.34, 0, 0.58, 0.51, 0.175, iris)
    at(0.47, 0, 0.31, 0.375, 0.086, 0x110c09)
    at(0.56, 0.235, 0.089, 0.076, 0.048, 0xfaf7e8)
  }
  glass.finish()
  return (t, period) => {
    const cycle = T.MathUtils.euclideanModulo(t + 0.1 * sin(0.44 * t), period)
    axis.scale.y =
      0.05 +
      0.95 * smooth(Math.abs(cycle - 0.11), 0.009, cycle < 0.11 ? 0.098 : 0.152)
  }
}

// Shift the pigmentation over continuous cheek, brow and muzzle surfaces.
// The orbital marking and tear line stay flush as the animal turns its head.
function maskTint(tiger, color) {
  const base = new T.Color(color)
  const cheek = new T.Color(tiger ? 0xfff8ed : 0xe7cc9f)
  const nose = new T.Color(tiger ? 0xceb89e : 0x955831)
  return (c, x, y, z) => {
    const u = Math.abs(x)
    const eyeDist = ((u - 0.096) / 0.046) ** 2 + ((y - 0.049) / 0.031) ** 2
    c.copy(base)
    c.lerp(
      cheek,
      0.85 * smooth(z, 0.213, 0.355) * (1 - smooth(y, -0.064, -0.009)),
    )
    c.lerp(nose, (1 - smooth(u, 0.025, 0.064)) * smooth(z, 0.31, 0.397))
    c.lerp(
      cheek,
      0.75 *
        Math.exp(-(((u - 0.112) / 0.063) ** 2 + ((y - 0.02) / 0.036) ** 2)) *
        smooth(z, 0.185, 0.249),
    )
    c.lerp(shadowFur, 0.94 * Math.exp(-eyeDist) * smooth(z, 0.184, 0.266))
    if (tiger) {
      // Broken chevrons above the eyes, swept vertical bars at the temples.
      const edge =
        y + 0.1 * u + 0.013 * sin(72 * u + 19 * y) + 0.007 * sin(z * 65)
      const crown = 1 - smooth(Math.abs(sin(edge * 71)), 0.21, 0.64)
      const bar =
        1 -
        smooth(Math.abs(sin(46 * z + 13 * y + 0.46 * cos(49 * y))), 0.32, 0.71)
      const mask = Math.max(
        crown * smooth(y, 0.087, 0.141) * smooth(z, 0.06, 0.19),
        bar * smooth(u, 0.1, 0.16) * smooth(0.28 - z, 0, 0.083),
      )
      c.lerp(shadowFur, mask)
    }
  }
}

export function giraffe(g, mat) {
  const skin = mat.clone()
  skin.vertexColors = true
  const pattern = (x, y, z) => [(z + 0.41 * x) / 2.07, (y + 0.22 * x) / 2.07]
  const top = pivot(g)
  const flank = batch(top, skin, pattern),
    legs = batch(g, skin, pattern),
    plain = batch(g)
  const upper = [
    [0, 2.1, -0.12, 0.454, 0.569, 0.958],
    [0, 2.15, 0.445, 0.435, 0.582, 0.59],
    [0, 2.049, -0.669, 0.405, 0.452, 0.456],
    [0, 2.475, 0.501, 0.313, 0.403, 0.5],
    [0, 2.266, 0.74, 0.311, 0.49, 0.366],
  ]
  for (const s of sides) {
    upper.push(
      [s * 0.227, 1.974, -0.68, 0.204, 0.493, 0.306],
      [s * 0.225, 2.15, 0.6, 0.225, 0.55, 0.265],
    )
    for (const front of [false, true]) {
      const x = s * 0.27,
        z = front ? 0.667 : -0.69,
        step = (front ? 1 : -1) * s * 0.182
      const footZ = z + step
      const kneeZ = z + (front ? 0.002 : -0.183) + step * 0.55
      legs.profile(0xffffff, [
        [x, 0.657, kneeZ * 0.77 + footZ * 0.23, 0.051, 0.054],
        [x, 0.855, kneeZ, 0.057, 0.071],
        [x, 0.96, kneeZ, 0.081, 0.092],
        [x, 1.024, kneeZ, 0.076, 0.092],
        [x, 1.13, kneeZ * 0.86 + z * 0.14, 0.071, 0.088],
        [x, 1.35, kneeZ * 0.54 + z * 0.46, 0.086, front ? 0.097 : 0.124],
        [
          x,
          1.53,
          kneeZ * 0.2 + z * 0.8 + (front ? 0 : 0.066),
          front ? 0.108 : 0.137,
          front ? 0.116 : 0.194,
        ],
        [x, 1.75, z, 0.135, front ? 0.156 : 0.186],
        [x, 1.94, z, 0.151, 0.19],
      ])
      plain.profile(0xe2bb82, [
        [x, 0.066, footZ, 0.06, 0.068],
        [x, 0.119, footZ - 0.022, 0.055, 0.059],
        [x, 0.176, footZ - 0.036, 0.068, 0.07],
        [x, 0.235, footZ - 0.037, 0.049, 0.055],
        [x, 0.357, kneeZ * 0.24 + footZ * 0.76, 0.044, 0.049],
        [x, 0.68, kneeZ * 0.77 + footZ * 0.23, 0.054, 0.057],
      ])
      for (const toe of sides)
        plain.oval(
          0x443a32,
          x + toe * 0.036,
          0.064,
          footZ + 0.048,
          0.041,
          0.065,
          0.103,
          0.21,
        )
    }
  }
  flank.muscles('giraffe-shoulders', upper, 0.123, 48)
  flank.finish()
  legs.finish()
  plain.finish()

  // Taper from the withers to the poll. The head, mane and ossicones pivot
  // with this frame, so the chin stays attached through a long browsing arc.
  const neck = pivot(g, 0, 2.49, 0.647)
  const cervical = batch(neck, skin, (x, y, z) =>
      pattern(x, y + 2.49, z + 0.647),
    ),
    bristles = batch(neck)
  const occiput = [0, 2.052, 0.765]
  const axis = (t) => [0, t * occiput[1], t * occiput[2] + 0.09 * sin(t * PI)]
  cervical.profile(
    0xffffff,
    Array.from({ length: 26 }, (_, i) => {
      const t = i / 25,
        r = 0.142 + 0.165 * (1 - t) ** 2 + 0.016 * Math.pow(t, 5)
      return [...axis(t), r, r * 1.185]
    }),
    28,
  )
  cervical.finish()
  for (let j = 0; j < 72; j++) {
    const t = j / 71,
      [, y, z] = axis(t),
      edge = z - 0.165 - 0.19 * (1 - t) ** 2
    bristles.taper(
      j % 4 ? 0x68391e : 0x482716,
      [0, y, edge + 0.018],
      [0.023 * cos(2 * j), y + 0.024, edge - 0.09 - 0.036 * sin(9 * j)],
      0.036,
    )
  }
  bristles.finish()
  const head = pivot(neck, ...occiput)
  const face = batch(head),
    ears = []
  const buff = new T.Color(0xdab984),
    bridge = new T.Color(0x8a593b),
    lipTone = new T.Color(0x745646)
  face.muscles(
    'giraffe-face',
    [
      [0, 0.026, 0.091, 0.168, 0.199, 0.248],
      [0, 0.038, 0.221, 0.128, 0.158, 0.176],
      [0, -0.015, 0.307, 0.108, 0.128, 0.176],
      [0, -0.068, 0.409, 0.102, 0.108, 0.117],
      [0, -0.112, 0.474, 0.128, 0.079, 0.117],
      [0, -0.146, 0.254, 0.108, 0.076, 0.189],
      ...sides.map((s) => [s * 0.126, 0.096, 0.151, 0.056, 0.068, 0.083]),
    ],
    0.033,
    36,
    (c, x, y, z) => {
      const side = Math.abs(x)
      const fleck = sin(z * 49 + 0.7 * sin(y * 67)) * cos(y * 39 + sin(x * 56))
      c.copy(bridge).lerp(buff, smooth(z + 0.027 * fleck, 0.019, 0.274))
      c.lerp(
        bridge,
        0.62 * smooth(fleck, 0.19, 0.46) * (1 - smooth(z, 0.12, 0.29)),
      )
      c.lerp(lipTone, smooth(z, 0.369, 0.562))
      c.lerp(
        shadowFur,
        0.86 *
          Math.exp(-(((z - 0.18) / 0.05) ** 2 + ((y - 0.096) / 0.038) ** 2)) *
          smooth(side, 0.094, 0.151),
      )
    },
  )
  face.oval(0x443125, 0, -0.177, 0.462, 0.119, 0.02, 0.103)

  for (const s of sides) {
    face.taper(
      0xb88550,
      [s * 0.088, 0.171, 0.033],
      [s * 0.108, 0.387, -0.016],
      0.056,
      0.032,
    )
    face.oval(0x563322, s * 0.108, 0.38, -0.015, 0.045, 0.057, 0.047)
    face.strand(
      0xc29865,
      [
        [s * 0.159, 0.142, 0.121],
        [s * 0.179, 0.14, 0.158],
        [s * 0.156, 0.127, 0.218],
      ],
      0.012,
    )

    face.oval(
      0x45342b,
      s * 0.085,
      -0.086,
      0.548,
      0.028,
      0.013,
      0.024,
      0,
      s * 0.34,
    )
    for (let j = 0; j < 6; j++)
      face.taper(
        0x2b2117,
        [s * 0.172, 0.139, 0.15 + j * 0.008],
        [s * 0.231, 0.153, 0.145 + j * 0.011],
        0.004,
      )
    const ear = pivot(head, s * 0.109, 0.122, -0.016)
    const shell = batch(ear)
    shell.oval(0xc48b45, s * 0.132, 0, 0, 0.163, 0.067, 0.051, 0, s * 0.31)
    shell.oval(
      0xefd1ac,
      s * 0.147,
      0.002,
      0.021,
      0.137,
      0.051,
      0.04,
      0,
      s * 0.31,
    )
    shell.oval(0x855038, s * 0.117, 0, 0.044, 0.083, 0.032, 0.026, 0, s * 0.31)
    shell.finish()
    ears.push(ear)
  }
  face.finish()
  const blink = eyes(head, 0.174, 0.102, 0.177, 0.035, 0x70432c, 1.03)
  const lip = pivot(head, 0, -0.172, 0.369)
  const jaw = batch(lip)
  jaw.oval(0xae926c, 0, -0.031, 0.044, 0.113, 0.044, 0.138)
  jaw.oval(0x825f43, 0, -0.022, 0.121, 0.106, 0.033, 0.07)
  jaw.finish()
  const tail = pivot(g, 0, 2.233, -1.015),
    tuft = batch(tail)
  tuft.strand(
    0xb57945,
    [
      [0, 0, 0],
      [0, -0.272, -0.161],
      [0, -0.74, -0.187],
      [0.03, -0.98, -0.145],
    ],
    0.031,
  )
  for (let i = 0; i < 12; i++)
    tuft.taper(
      0x392520,
      [0, -0.894, -0.161],
      [
        0.063 * cos(i * 2.4),
        -1.288 + 0.055 * sin(i),
        -0.16 + 0.08 * sin(i * 2.4),
      ],
      0.03,
    )
  tuft.finish()
  return (t) => {
    blink(t, 5.31)
    top.scale.x = 1 + 0.013 * sin(t * 1.31)
    // The poll compensates for the changing neck angle. Chewing tracks a
    // lateral elliptical cycle interspersed with short pauses.
    const browse = smooth(cos(0.324 * t + 0.17 * sin(0.51 * t)), 0.29, 0.967)
    const chew = smooth(cos(0.79 * t), -0.92, -0.32)
    const bite = t * 5.71 + 0.25 * sin(t * 1.17)
    neck.rotation.x = 0.035 + 0.044 * sin(0.56 * t) + 0.521 * browse
    neck.rotation.z = 0.053 * sin(0.46 * t) + 0.038 * browse
    head.rotation.y =
      0.384 * Math.tanh(1.62 * sin(t * 0.45)) + 0.093 * sin(t * 1.23)
    head.rotation.x =
      0.064 -
      0.67 * neck.rotation.x +
      0.082 * sin(t * 1.19) +
      0.021 * chew * cos(bite)
    lip.rotation.x = 0.013 + 0.119 * chew * (0.5 + 0.5 * sin(bite))
    lip.position.x = 0.013 * cos(bite) * chew
    lip.position.z = 0.369 + 0.005 * sin(bite) * chew
    ears.forEach((e, i) => {
      e.rotation.z =
        (i ? 1 : -1) *
        (0.22 + 0.3 * Math.pow(0.5 + 0.5 * sin(2.3 * t + 3 * i), 15))
    })
    tail.rotation.z = 0.16 * sin(1.4 * t) + 0.27 * Math.pow(sin(0.69 * t), 7)
  }
}

// Broad scapulae and pelvis are blended into the back. The stifle projects
// forward, and the hock bends back over the rear paw (digitigrade stance).
export function bigCat(g, color, isTiger = false) {
  const tawny = new T.Color(color).lerp(
    new T.Color(0x97806c),
    isTiger ? 0 : 0.2,
  )
  const fur = new T.MeshStandardMaterial({
    color: tawny,
    vertexColors: true,
    roughness: 0.94,
    map: catCoat(isTiger),
  })
  const uv = (x, y, z) => [0.5 + 0.425 * z + 0.065 * x, 0.035 + 0.84 * y]
  const dark = 0x392a25
  const white = isTiger ? 0xfdf8ef : 0xf5dbb3
  const belly = isTiger ? 0xddd9d2 : 0xf9eee2
  const body = pivot(g)
  const back = batch(body, fur, uv)
  const muscles = [
    [0, 0.747, -0.052, 0.267, 0.28, 0.759],
    [0, 0.703, 0.268, 0.294, 0.323, 0.425],
    [0, 0.807, -0.565, 0.248, 0.246, 0.303],
    [0, 0.833, 0.564, 0.248, 0.264, 0.331],
    [0, 0.907, 0.709, 0.213, 0.213, 0.227],
  ]
  const legs = batch(g, fur, uv)
  for (const s of sides) {
    muscles.push(
      [s * 0.154, 0.776, 0.442, 0.147, 0.284, 0.226],
      [s * 0.14, 0.701, -0.555, 0.154, 0.323, 0.239],
    )
    for (const front of [false, true]) {
      const x = s * 0.178,
        z = front ? 0.464 : -0.571
      const offset = (front ? 1 : -1) * s * 0.126
      const paw = z + offset
      const mid = z + (front ? -0.044 : 0.108) + offset * 0.52
      const low = z + (front ? 0.019 : -0.088) + offset * 0.93
      const a = front ? 0.177 : 0.25
      legs.profile(0xffffff, [
        [x, 0.03, paw + 0.024, 0.072, 0.088],
        [x, 0.072, paw + 0.013, 0.083, 0.103],
        [x, 0.114, paw - 0.009, 0.061, 0.069],
        [x, a - 0.025, low, 0.065, 0.072],
        [x, a + 0.027, low, 0.068, 0.073],
        [x, 0.36, (mid + low) * 0.5, 0.072, 0.09],
        [x, 0.442, mid, 0.089, 0.101],
        [x, 0.51, mid, 0.107, front ? 0.106 : 0.136],
        [x, 0.625, z + (mid - z) * 0.58, 0.13, 0.167],
        [x, 0.748, z, 0.131, 0.159],
      ])
      for (let toe = 0; toe < 4; toe++) {
        const t = toe - 1.5
        legs.oval(
          belly,
          x + t * 0.038,
          0.043,
          paw + 0.098 - 0.013 * t * t,
          0.029,
          0.044,
          0.059,
        )
      }
    }
  }
  back.muscles('cat-shoulders', muscles, 0.088, 46)
  back.finish()
  legs.finish()
  const head = pivot(g, 0, 0.919, 0.791)
  const face = batch(head)
  if (!isTiger) {
    const mane = batch(body)
    mane.oval(0x482616, 0, 0.845, 0.637, 0.363, 0.381, 0.31)
    mane.finish()
    maneFur(body)
  }
  const skull = batch(
    head,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      map: catCoat(isTiger, true),
    }),
    (x, y, z) => [
      Math.min(0.99, (0.452 - z + Math.abs(x) * 0.38) * 1.8),
      0.51 + y * 2.05,
    ],
  )
  skull.muscles(
    'feline-skull',
    [
      [0, 0.016, 0.082, 0.2, 0.194, 0.222],
      [0, 0.049, 0.182, 0.163, 0.149, 0.152],
      [0, 0.01, 0.27, 0.083, 0.097, 0.112],
      [0, -0.026, 0.334, 0.066, 0.065, 0.071],
      ...sides.flatMap((s) => [
        [s * 0.121, -0.024, 0.153, 0.089, 0.122, 0.129],
        [s * 0.086, 0.091, 0.247, 0.079, 0.044, 0.064],
        [s * 0.063, -0.068, 0.319, 0.079, 0.063, 0.085],
        [s * 0.157, -0.056, 0.111, 0.053, 0.094, 0.079],
      ]),
    ],
    0.041,
    42,
    maskTint(isTiger, color),
  )
  skull.finish()
  const blink = eyes(
    head,
    0.096,
    0.049,
    0.317,
    0.027,
    isTiger ? 0x7d9ea1 : 0xb18445,
    0.54,
  )

  // Broad nasal leather narrows down to the central philtrum.
  face.profile(isTiger ? 0x986055 : 0x432e29, [
    [0, -0.063, 0.404, 0.006, 0.005],
    [0, -0.049, 0.405, 0.034, 0.014],
    [0, -0.035, 0.404, 0.06, 0.021],
    [0, -0.02, 0.398, 0.064, 0.021],
    [0, -0.011, 0.389, 0.035, 0.017],
    [0, -0.009, 0.381, 0.008, 0.008],
  ])
  face.strand(
    0x38241e,
    [
      [0, -0.055, 0.409],
      [0, -0.082, 0.399],
      [0, -0.11, 0.385],
    ],
    0.003,
  )
  const jaw = pivot(head, 0, -0.093, 0.181)
  const mandible = batch(jaw)
  mandible.oval(0x372725, 0, -0.028, 0.123, 0.115, 0.025, 0.095)
  mandible.oval(
    isTiger ? 0xd5cdc1 : 0xc3a77c,
    0,
    -0.054,
    0.118,
    0.094,
    0.044,
    0.094,
  )
  mandible.finish()
  const ears = []
  for (const s of sides) {
    face.oval(
      0x241915,
      s * 0.039,
      -0.032,
      0.42,
      0.015,
      0.007,
      0.006,
      0,
      s * 0.38,
    )
    face.strand(
      dark,
      [
        [s * 0.059, -0.111, 0.386],
        [s * 0.101, -0.119, 0.343],
        [s * 0.128, -0.093, 0.285],
      ],
      0.004,
    )
    face.strand(
      shadowFur,
      [
        [s * 0.119, 0.056, 0.305],
        [s * 0.101, 0.064, 0.318],
        [s * 0.075, 0.049, 0.333],
        [s * 0.068, 0.022, 0.347],
        [s * 0.073, 0.001, 0.365],
      ],
      0.0045,
    )
    for (let j = 0; j < 8; j++) {
      const y = -0.088 + j * 0.0053,
        turn = sin(j * 2.41)
      const q = 0.095 + 0.014 * turn
      const z =
        0.319 +
        0.085 *
          Math.sqrt(
            Math.max(
              0,
              1 - ((q - 0.063) / 0.079) ** 2 - ((y + 0.068) / 0.063) ** 2,
            ),
          )
      face.oval(dark, s * q, y, z, 0.0032, 0.003, 0.003)
      face.strand(
        cream,
        [
          [s * q, y, z],
          [s * 0.158, y + 0.002, z + 0.018],
          [s * (0.222 + 0.029 * turn), y - 0.052 + j * 0.009, z - 0.032],
        ],
        0.00074,
      )
    }
    const ear = pivot(head, s * 0.135, 0.129, 0.038)
    const shell = batch(ear)
    shell.oval(
      isTiger ? 0x2c251f : 0x674126,
      s * 0.018,
      0.03,
      0,
      0.059,
      0.066,
      0.035,
      0,
      -s * 0.39,
    )
    shell.oval(
      isTiger ? 0xab9682 : 0x876348,
      s * 0.017,
      0.034,
      0.016,
      0.05,
      0.052,
      0.025,
      0,
      -s * 0.39,
    )
    shell.oval(0x543a2d, s * 0.014, 0.027, 0.028, 0.035, 0.041, 0.02)
    if (isTiger) shell.oval(white, s * 0.016, 0.052, -0.03, 0.031, 0.023, 0.009)
    shell.finish()
    ears.push(ear)
  }
  face.finish()
  const tail = pivot(g, 0, 0.789, -0.756),
    brush = batch(tail)
  const point = (t) => [
    0.12 * t + 0.15 * t * t,
    0.075 * sin(6.2 * t) - 0.597 * t,
    -0.573 * t - 0.098 * sin(t * 4.3),
  ]
  for (let j = 0; j < 20; j++) {
    const t = j / 20
    brush.taper(
      isTiger && j % 3 === 1 ? dark : color,
      point(t),
      point(t + 0.05),
      0.042 - 0.013 * t,
      0.042 - 0.013 * (t + 0.05),
    )
  }
  brush.oval(
    dark,
    ...point(1),
    0.038,
    isTiger ? 0.046 : 0.088,
    isTiger ? 0.04 : 0.052,
    0.43,
    0.47,
  )
  brush.finish()
  return (t) => {
    blink(t, isTiger ? 4.96 : 3.82)
    const breath = sin(1.62 * t + 0.15 * sin(t * 0.42))
    jaw.rotation.x =
      0.004 + 0.033 * (1 + breath) * smooth(cos(0.51 * t), -0.53, 0.73)
    body.scale.x = 1 + 0.016 * breath
    body.scale.y = 1 + 0.006 * sin(1.62 * t)
    const interest = Math.tanh(2.2 * sin(0.47 * t + 0.29 * cos(0.24 * t)))
    head.rotation.y =
      (isTiger ? 1 : -1) * (0.174 + 0.215 * interest) + 0.043 * sin(1.17 * t)
    head.rotation.x =
      0.108 + 0.042 * cos(t * 0.81) + 0.24 * smooth(sin(0.396 * t), 0.63, 0.998)
    head.rotation.z = 0.039 * interest
    head.position.y = 0.919 + 0.006 * breath - 0.017 * head.rotation.x
    tail.rotation.y = 0.511 * sin(1.33 * t) + 0.169 * cos(2.52 * t)
    tail.rotation.z = 0.286 * sin(1.86 * t)
    ears.forEach((e, i) => {
      e.rotation.y =
        (i ? 1 : -1) *
        (0.175 + 0.458 * Math.pow(0.5 + 0.5 * sin(1.55 * t + i * 2), 18))
    })
  }
}
