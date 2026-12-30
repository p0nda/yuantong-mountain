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
  function muscles(name, volumes, smooth, resolution) {
    add(sculpt(name, material, volumes, smooth, resolution).clone(), 0xffffff)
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

function eyelids(b, side, x, y, z, width, iris) {
  const s = side,
    w = width
  b.oval(eye, s * x, y, z, w, w * 0.72, w * 0.79)
  b.oval(
    iris,
    s * (x + w * 0.39),
    y,
    z + w * 0.49,
    w * 0.64,
    w * 0.63,
    w * 0.38,
    0,
    0,
    s * 0.55,
  )
  b.oval(
    eye,
    s * (x + w * 0.56),
    y,
    z + w * 0.67,
    w * 0.34,
    w * 0.5,
    w * 0.21,
    0,
    0,
    s * 0.55,
  )
  b.oval(
    0xfff7dc,
    s * (x + w * 0.49),
    y + w * 0.23,
    z + w * 0.86,
    w * 0.13,
    w * 0.13,
    w * 0.12,
  )
  b.strand(
    0x382620,
    [
      [s * (x - w * 0.78), y, z + w * 0.33],
      [s * x, y + w * 0.68, z + w * 0.38],
      [s * (x + w * 0.78), y + w * 0.39, z - w * 0.36],
    ],
    w * 0.16,
  )
}

export function giraffe(g, mat) {
  const skin = mat.clone()
  skin.vertexColors = true
  const pattern = (x, y, z) => [(z + 0.5 * x) / 2.18, (y + 0.28 * x) / 2.18]
  const top = pivot(g)
  const flank = batch(top, skin, pattern),
    legs = batch(g, skin, pattern),
    plain = batch(g)
  const upper = [
    [0, 2.13, -0.12, 0.448, 0.563, 0.91],
    [0, 2.15, 0.445, 0.435, 0.582, 0.59],
    [0, 2.08, -0.669, 0.406, 0.441, 0.436],
    [0, 2.48, 0.535, 0.312, 0.394, 0.439],
    [0, 2.27, 0.744, 0.31, 0.481, 0.352],
  ]
  for (const s of sides) {
    upper.push(
      [s * 0.227, 2.016, -0.68, 0.215, 0.486, 0.303],
      [s * 0.225, 2.15, 0.6, 0.225, 0.55, 0.265],
    )
    for (const front of [false, true]) {
      const x = s * 0.27,
        z = front ? 0.667 : -0.69,
        step = (front ? 1 : -1) * s * 0.137
      const footZ = z + step
      const kneeZ = z + (front ? 0.01 : -0.225) + step * 0.45
      legs.profile(0xffffff, [
        [x, 0.657, kneeZ * 0.77 + footZ * 0.23, 0.051, 0.054],
        [x, 0.855, kneeZ, 0.057, 0.071],
        [x, 0.96, kneeZ, 0.081, 0.092],
        [x, 1.024, kneeZ, 0.076, 0.092],
        [x, 1.13, kneeZ * 0.86 + z * 0.14, 0.071, 0.088],
        [x, 1.45, kneeZ * 0.38 + z * 0.62, 0.089, front ? 0.11 : 0.145],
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
  const cervical = batch(neck, skin, pattern),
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
  face.oval(0xc28c50, 0, 0.044, 0.09, 0.169, 0.202, 0.238)
  face.oval(0xe1b26f, 0, -0.025, 0.244, 0.137, 0.155, 0.256, 0.362)
  face.oval(0xb38a61, 0, -0.109, 0.419, 0.128, 0.104, 0.142, 0.225)
  face.oval(0x604434, 0, -0.17, 0.45, 0.123, 0.028, 0.11)
  face.oval(0xefe0c6, 0, -0.189, 0.309, 0.103, 0.059, 0.209, 0.167)
  for (const s of sides) {
    face.taper(
      0xb88550,
      [s * 0.088, 0.171, 0.033],
      [s * 0.108, 0.387, -0.016],
      0.056,
      0.032,
    )
    face.oval(0x563322, s * 0.108, 0.38, -0.015, 0.045, 0.057, 0.047)
    face.oval(0x774327, s * 0.125, 0.089, 0.055, 0.054, 0.105, 0.162)
    face.oval(0xe8c890, s * 0.146, 0.134, 0.164, 0.051, 0.065, 0.093)
    eyelids(face, s, 0.157, 0.111, 0.175, 0.044, 0x542e1a)
    face.oval(
      0x45342b,
      s * 0.076,
      -0.087,
      0.523,
      0.036,
      0.019,
      0.037,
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
  const lip = pivot(head, 0, -0.172, 0.369)
  const jaw = batch(lip)
  jaw.oval(0xc9a87e, 0, -0.032, 0.056, 0.114, 0.045, 0.124)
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
    top.scale.x = 1 + 0.013 * sin(t * 1.31)
    neck.rotation.x =
      0.025 +
      0.089 * sin(t * 0.51) +
      0.31 * Math.pow(0.5 + 0.5 * cos(0.327 * t), 8)
    neck.rotation.z = 0.078 * sin(0.52 * t)
    head.rotation.y = 0.466 * sin(t * 0.47) + 0.11 * sin(1.23 * t)
    head.rotation.x = 0.06 - 0.52 * neck.rotation.x + 0.11 * sin(1.2 * t)
    lip.rotation.x = 0.073 + 0.073 * sin(t * 5.1)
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
  const tawny = new T.Color(color)
  const fur = new T.MeshStandardMaterial({
    color: tawny,
    vertexColors: true,
    roughness: 0.94,
    map: catCoat(isTiger),
  })
  const uv = (x, y, z) => [
    0.5 + 0.425 * z + 0.065 * x,
    Math.max(0.012, (y - 0.26) * 0.98),
  ]
  const dark = 0x392a25
  const white = isTiger ? 0xfdf8ef : 0xf5dbb3
  const belly = isTiger ? 0xebe5dc : 0xe1be8c
  const body = pivot(g)
  const back = batch(body, fur, uv)
  const muscles = [
    [0, 0.729, -0.052, 0.277, 0.286, 0.734],
    [0, 0.703, 0.268, 0.294, 0.323, 0.425],
    [0, 0.776, -0.565, 0.251, 0.253, 0.294],
    [0, 0.833, 0.564, 0.248, 0.264, 0.331],
    [0, 0.921, 0.732, 0.219, 0.221, 0.228],
  ]
  const paws = batch(g),
    legs = batch(g, fur, uv)
  for (const s of sides) {
    muscles.push(
      [s * 0.154, 0.776, 0.442, 0.147, 0.284, 0.226],
      [s * 0.14, 0.691, -0.555, 0.16, 0.314, 0.234],
    )
    for (const front of [false, true]) {
      const x = s * 0.178,
        z = front ? 0.464 : -0.571
      const offset = (front ? 1 : -1) * s * 0.078
      const paw = z + offset
      const mid = z + (front ? -0.078 : 0.134)
      const low = z + (front ? 0.008 : -0.11) + offset * 0.69
      const wrist = [x, front ? 0.17 : 0.248, low]
      const a = front ? 0.17 : 0.248
      legs.profile(0xffffff, [
        [x, a - 0.017, low, 0.054, 0.067],
        [x, a + 0.027, low, 0.068, 0.073],
        [x, 0.36, (mid + low) * 0.5, 0.072, 0.09],
        [x, 0.442, mid, 0.089, 0.101],
        [x, 0.51, mid, 0.107, front ? 0.106 : 0.136],
        [x, 0.625, z + (mid - z) * 0.58, 0.13, 0.167],
        [x, 0.748, z, 0.131, 0.159],
      ])
      paws.oval(belly, ...wrist, 0.066, 0.079, 0.065)
      paws.taper(belly, wrist, [x, 0.065, paw], 0.062, 0.063)
      paws.oval(belly, x, 0.066, paw + 0.021, 0.084, 0.068, 0.112)
      for (let toe = 0; toe < 4; toe++) {
        const t = toe - 1.5
        paws.oval(
          white,
          x + t * 0.041,
          0.043,
          paw + 0.115 - 0.012 * t * t,
          0.026,
          0.043,
          0.056,
        )
      }
      if (isTiger) {
        for (let j = 0; j < 3; j++) {
          const y = 0.23 + j * 0.071
          const z0 = low + ((mid - low) * (y - wrist[1])) / (0.465 - wrist[1])
          paws.strand(
            dark,
            [
              [x + s * 0.038, y, z0 - 0.043],
              [x + s * 0.071, y - 0.017, z0],
              [x + s * 0.034, y + 0.006, z0 + 0.056],
            ],
            0.009,
          )
        }
      }
    }
  }
  back.muscles('cat-shoulders', muscles, 0.088, 46)
  back.finish()
  legs.finish()
  paws.finish()
  const head = pivot(g, 0, 0.943, 0.807)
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
      color,
      vertexColors: true,
      roughness: 0.9,
      map: catCoat(isTiger, true),
    }),
    (x, y, z) => [
      Math.min(0.99, (0.433 - z + Math.abs(x) * 0.54) * 1.65),
      0.517 + y * 2.08,
    ],
  )
  skull.muscles(
    'cat-head',
    [
      [0, 0.011, 0.101, 0.213, 0.204, 0.253],
      [0, 0.065, 0.195, 0.169, 0.143, 0.164],
      [0, 0.021, 0.291, 0.089, 0.089, 0.131],
      ...sides.map((s) => [s * 0.122, -0.024, 0.158, 0.094, 0.123, 0.141]),
    ],
    0.042,
    36,
  )
  skull.finish()
  face.oval(dark, 0, -0.091, 0.327, 0.138, 0.038, 0.092)
  face.oval(white, 0, -0.117, 0.325, 0.111, 0.051, 0.086)
  face.oval(0x402c29, 0, -0.004, 0.405, 0.072, 0.038, 0.036)
  face.oval(0xae7767, 0, 0.005, 0.421, 0.061, 0.024, 0.018)
  const ears = []
  for (const s of sides) {
    face.oval(white, s * 0.069, -0.046, 0.333, 0.083, 0.068, 0.091)
    face.oval(0x211717, s * 0.043, 0, 0.434, 0.019, 0.011, 0.008)
    face.oval(
      white,
      s * 0.109,
      0.068,
      0.296,
      0.067,
      0.042,
      0.038,
      0,
      s * 0.19,
      s * 0.47,
    )
    face.oval(
      color,
      s * 0.107,
      0.115,
      0.278,
      0.078,
      0.031,
      0.059,
      0,
      s * 0.18,
      s * 0.49,
    )
    eyelids(face, s, 0.103, 0.073, 0.328, 0.03, isTiger ? 0x90b4c0 : 0xb5812d)
    face.strand(
      dark,
      [
        [s * 0.075, 0.067, 0.34],
        [s * 0.066, 0.043, 0.355],
        [s * 0.073, 0.032, 0.365],
      ],
      0.008,
    )
    for (let j = 0; j < 5; j++) {
      const y = -0.075 + j * 0.011
      face.oval(
        0x453629,
        s * (0.089 + 0.013 * (j % 2)),
        y,
        0.412,
        0.005,
        0.005,
        0.005,
      )
      face.strand(
        cream,
        [
          [s * 0.1, y, 0.4],
          [s * 0.172, y + 0.009, 0.417],
          [s * (0.235 + 0.021 * sin(j)), y - 0.016 + 0.008 * j, 0.389],
        ],
        0.00135,
      )
    }
    if (isTiger) {
      // White cheek ruffs, broken forehead chevrons and black eye bars.
      for (let j = 0; j < 3; j++) {
        const y = 0.113 - 0.073 * j
        face.taper(
          white,
          [s * 0.161, y, 0.214],
          [s * 0.23, y - 0.053, 0.149],
          0.052,
        )
        face.strand(
          dark,
          [
            [s * 0.154, y + 0.01, 0.28],
            [s * 0.197, y - 0.018, 0.244],
            [s * 0.218, y - 0.041, 0.169],
          ],
          0.008,
        )
      }
      for (let j = 0; j < 3; j++) {
        const y = 0.159 + 0.019 * j,
          z = 0.29 - 0.03 * j
        face.strand(
          dark,
          [
            [s * 0.006, y, z],
            [s * 0.045, y + 0.007, z - 0.005],
            [s * (0.111 - 0.01 * j), y - 0.013, z - 0.041],
          ],
          0.008,
        )
      }
    }
    const ear = pivot(head, s * 0.145, 0.139, 0.043),
      cupped = batch(ear)
    cupped.oval(
      isTiger ? dark : 0x714427,
      s * 0.026,
      0.031,
      0,
      0.066,
      0.073,
      0.04,
      0,
      -s * 0.43,
    )
    cupped.oval(
      white,
      s * 0.023,
      0.033,
      0.019,
      0.056,
      0.06,
      0.032,
      0,
      -s * 0.43,
    )
    cupped.oval(0x835846, s * 0.024, 0.035, 0.037, 0.043, 0.039, 0.018)
    if (isTiger)
      cupped.oval(white, s * 0.024, 0.049, -0.036, 0.036, 0.031, 0.017)
    cupped.finish()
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
    body.scale.x = 1 + 0.019 * sin(1.62 * t)
    body.scale.y = 1 + 0.006 * sin(1.62 * t)
    head.rotation.y = 0.32 * sin(0.63 * t) + 0.153 * cos(1.23 * t)
    head.rotation.x = 0.092 * sin(0.74 * t) + 0.067 * cos(1.48 * t)
    tail.rotation.y = 0.511 * sin(1.33 * t) + 0.169 * cos(2.52 * t)
    tail.rotation.z = 0.286 * sin(1.86 * t)
    ears.forEach((e, i) => {
      e.rotation.y =
        (i ? 1 : -1) *
        (0.175 + 0.458 * Math.pow(0.5 + 0.5 * sin(1.55 * t + i * 2), 18))
    })
  }
}
