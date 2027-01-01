import { habitatSurface, groundMaterial } from './surfaces.js'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'
import { monkeyStudy } from './monkey.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sculpt } from './wildlife-sculpt.js'
import * as T from 'three'
import { grain, hide } from './materials.js'
import { giraffe, giraffeHide, bigCat } from './savanna.js'
import { height } from './park.js'
import { ENCLOSURES, MONKEY_HILL } from './park-data.js'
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
// Merge rigid local details (toes, wrinkles, lips, tufts) by material. Moving
// joints remain separate. Each species reuses the same local geometry.
const anatomyParts = new Map()
function rigidDetails(parent, key) {
  const byMaterial = new Map()
  for (const mesh of parent.children) {
    if (!mesh.isMesh || mesh.material === eye || mesh.geometry.attributes.color)
      continue
    const list = byMaterial.get(mesh.material) || []
    list.push(mesh)
    byMaterial.set(mesh.material, list)
  }
  let index = 0
  for (const [material, meshes] of byMaterial) {
    if (meshes.length < 2) continue
    const id = key + index++
    if (!anatomyParts.has(id)) {
      const parts = meshes.map((m) => {
        m.updateMatrix()
        return m.geometry.clone().applyMatrix4(m.matrix)
      })
      anatomyParts.set(id, mergeGeometries(parts))
      parts.forEach((p) => p.dispose())
    }
    parent.remove(...meshes)
    put(parent, anatomyParts.get(id), material, 0, 0, 0)
  }
}

// Give each region its own albedo. Keep this in the cached object space of
// the skin so markings move with the animal, including during breathing.
function tintSkin(mesh, tint) {
  const geo = mesh.geometry
  if (geo.userData.tinted) return
  geo.userData.tinted = true
  const { position: p, color: c } = geo.attributes
  for (let i = 0; i < p.count; i++) {
    const [red, green, blue] = tint(p.getX(i), p.getY(i), p.getZ(i))
    c.setXYZ(i, c.getX(i) * red, c.getY(i) * green, c.getZ(i) * blue)
  }
}

// Fast closure and slower opening. A long quiet interval separates blinks.
function lidOpening(t, period) {
  const u = T.MathUtils.euclideanModulo(t, period)
  return (
    0.05 +
    0.95 * T.MathUtils.smoothstep(Math.abs(u - 0.07), 0, u < 0.07 ? 0.07 : 0.14)
  )
}

// One translucent mesh per animal. Small ground contact shadows stay under
// each foot even when the directional shadow map is updated intermittently.
const contact = new T.MeshBasicMaterial({
  color: 0x311f16,
  depthWrite: false,
  transparent: true,
  vertexColors: true,
})
function contactPatches(g, patches, level = 0.012) {
  const pts = [],
    tint = [],
    triangles = []
  for (const [x, z, rx, rz] of patches) {
    const center = pts.length / 3
    pts.push(x, level, z)
    tint.push(1, 1, 1, 0.63)
    for (let j = 0; j < 16; j++) {
      const a = (j * Math.PI) / 8
      pts.push(x + rx * Math.sin(a), level, z + rz * Math.cos(a))
      tint.push(1, 1, 1, 0)
      triangles.push(center, center + 1 + j, center + 1 + ((j + 1) % 16))
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(tint, 4))
  geo.setIndex(triangles)
  const mesh = put(g, geo, contact, 0, 0, 0)
  mesh.castShadow = mesh.receiveShadow = false
}

// Bend a tapered trunk by integrating a unit tangent along its length.
// Ring positions are independent of frame rate. The tip curls back toward
// the mouth while the proximal third supports the weight of the trunk.
function articulatedTrunk(head, skin, calf) {
  const slices = 96,
    sides = 18
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(
    new Float32Array((slices + 1) * sides * 3),
    3,
  )
  const nor = new T.BufferAttribute(new Float32Array(pos.array.length), 3)
  const uv = [],
    shades = [],
    indices = [],
    radii = []
  const sine = [],
    cosine = []
  for (let k = 0; k < sides; k++) {
    sine.push(Math.sin((k * 2 * Math.PI) / sides))
    cosine.push(Math.cos((k * 2 * Math.PI) / sides))
  }
  for (let j = 0; j <= slices; j++) {
    const u = j / slices
    const corrugation = Math.sin(j * 2.24)
    radii.push(0.081 + 0.225 * (1 - u) ** 1.6 + 0.005 * corrugation)
    for (let k = 0; k < sides; k++) {
      uv.push(k / sides, 3 * u)
      const sun = 0.85 + 0.12 * corrugation
      const freckle =
        !calf && (j < 12 || j > 78) && Math.sin(741 * j + 361 * k) > 0.55
      shades.push(sun + (freckle ? 0.68 : 0), sun * 0.94, sun * 0.92)
      if (j === slices) continue
      const a = j * sides + k,
        b = j * sides + ((k + 1) % sides)
      indices.push(a, b, a + sides, a + sides, b, b + sides)
    }
  }
  geo.setIndex(indices)
  geo.setAttribute('position', pos.setUsage(T.DynamicDrawUsage))
  geo.setAttribute('normal', nor.setUsage(T.DynamicDrawUsage))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  geo.boundingSphere = new T.Sphere(new V(0, -0.94, 0.27), 2.1)
  const mat = skin.clone()
  mat.vertexColors = true
  const shaft = put(head, geo, mat, 0, 0.135, 0.609)
  const tip = group(shaft, 0, 0, 0)
  ell(tip, skin, 0, 0, -0.011, 0.081, 0.08, 0.047)
  ell(tip, skin, 0, 0.063, 0.018, 0.051, 0.025, 0.056)
  for (const side of [-1, 1])
    ell(tip, eye, side * 0.032, -0.004, 0.029, 0.018, 0.033, 0.009)

  const center = new V(),
    tangent = new V(),
    lateral = new V(),
    forward = new V()
  const basis = new T.Matrix4()
  const ds = (calf ? 2.33 : 2.46) / slices
  return (t) => {
    const curl = (0.5 + 0.5 * Math.sin(t * 0.67)) ** 2
    center.set(0, 0, 0)
    for (let j = 0; j <= slices; j++) {
      const u = j / slices
      const bend =
        0.54 * Math.exp(-8 * u) +
        0.06 +
        0.073 * Math.sin(0.92 * t - u * 2.5) +
        (2.01 + curl * 1.58) * T.MathUtils.smoothstep(u, 0.67 - 0.2 * curl, 1)
      const swing = 0.23 * Math.sin(t * 1.19 - u * 1.52) * Math.sin(u * 2.2)
      // Right-handed frame, with local +Z along the trunk.
      tangent.set(
        Math.sin(swing),
        -Math.cos(bend) * Math.cos(swing),
        Math.sin(bend) * Math.cos(swing),
      )
      if (j) center.addScaledVector(tangent, ds)
      forward.set(0, Math.sin(bend), Math.cos(bend))
      lateral.crossVectors(forward, tangent)
      const wrinkle = 0.21 * Math.cos(j * 2.24)
      const norm = 1 / Math.hypot(1, wrinkle)
      for (let k = 0; k < sides; k++) {
        const i = j * sides + k
        const x = cosine[k] * lateral.x
        const y = cosine[k] * lateral.y + sine[k] * forward.y
        const z = cosine[k] * lateral.z + sine[k] * forward.z
        const r = radii[j]
        pos.setXYZ(i, center.x + x * r, center.y + y * r, center.z + z * r)
        nor.setXYZ(
          i,
          norm * (x - wrinkle * tangent.x),
          norm * (y - wrinkle * tangent.y),
          norm * (z - wrinkle * tangent.z),
        )
      }
    }
    pos.needsUpdate = nor.needsUpdate = true
    tip.position.copy(center)
    tip.quaternion.setFromRotationMatrix(
      basis.makeBasis(lateral, forward, tangent),
    )
  }
}

// Thin asymmetric fans with a folded upper edge, a scalloped lower rim,
// and mottled patches of lighter skin visible on older Asian elephants.
function elephantEar(parent, skin, side, calf) {
  const ear = group(parent, side * 0.465, 0.026, 0.132)
  const mat = skin.clone()
  mat.vertexColors = true
  mat.side = T.DoubleSide
  const key = 'pinna' + side + calf
  if (!anatomyParts.has(key)) {
    const outline = new T.CatmullRomCurve3(
      [
        [0, 0.288, 0],
        [0.117, 0.469, -0.03],
        [0.411, 0.473, -0.071],
        [0.67, 0.341, -0.123],
        [0.766, 0.16, -0.192],
        [0.729, -0.164, -0.184],
        [0.633, -0.336, -0.137],
        [0.525, -0.508, -0.126],
        [0.378, -0.613, -0.111],
        [0.246, -0.53, -0.094],
        [0.109, -0.293, -0.059],
        [0.012, -0.091, 0],
      ].map(([x, y, z]) => new V(x, y, z)),
      true,
    )
    const fan = new T.BufferGeometry()
    const pts = [],
      cols = [],
      uv = [],
      idx = []
    const radial = 13,
      angular = 56
    for (let j = 0; j <= radial; j++) {
      const r = (j + 0.001) / (radial + 0.001)
      for (let k = 0; k < angular; k++) {
        const p = outline.getPoint(k / angular)
        const x = 0.245 + (p.x - 0.245) * r,
          y = -0.04 + (p.y + 0.04) * r
        const fold =
          0.079 * Math.sin(10 * x + 4 * y) * r +
          0.023 * Math.sin(31 * y + x * 7) * r * r
        const z = p.z * r + fold + 0.064 * Math.exp(-((y - 0.39) ** 2) / 0.006)
        pts.push(side * x, y, z)
        uv.push(x, y)
        const freckle =
          !calf && r > 0.73 && Math.sin(k * 9.234 + j * 4.121) > 0.3
        const v = 0.72 + 0.3 * r + 0.13 * Math.sin(19 * x + 5 * y)
        cols.push(v + (freckle ? 0.47 : 0), v * 0.92, v * 0.903)
        if (j) {
          const a = (j - 1) * angular + k,
            b = (j - 1) * angular + ((k + 1) % angular)
          if (side > 0) idx.push(a, b, a + angular, b, b + angular, a + angular)
          else idx.push(a, a + angular, b, b, a + angular, b + angular)
        }
      }
    }
    fan.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    fan.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    fan.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
    fan.setIndex(idx)
    fan.computeVertexNormals()
    anatomyParts.set(key, fan)
  }
  put(ear, anatomyParts.get(key), mat, 0, 0, 0)
  return ear
}

function restingRhino(g, skin) {
  skin = skin.clone()
  skin.color.setHex(0xaba396)
  skin.bumpScale = 0.027
  const crease = solid(0x695f57)
  const ears = [],
    eyes = []
  contactPatches(
    g,
    [
      [0, -0.42, 1.18, 1.77],
      [0, 1.72, 0.64, 0.71],
      [-0.7, 0.83, 0.39, 0.92],
      [0.7, 0.83, 0.39, 0.92],
    ],
    0.035,
  )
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
  tintSkin(back, (x, y, z) => {
    const side = Math.abs(x)
    const dust = Math.max(0, 0.6 - y) * 0.47
    const fold = z - 0.07 - 0.29 * (y - 0.65) ** 2 - 0.16 * (side - 0.58)
    const rear = z + 0.55 + 0.45 * (y - 0.5)
    const furrow = (d) => Math.exp(-((d / 0.044) ** 2))
    const shade =
      1 +
      0.1 * Math.sin(3 * y + 4 * z) -
      (0.31 * furrow(fold) + 0.24 * furrow(rear)) * side
    return [shade + dust, shade * 0.98, shade * 0.95 - dust]
  })
  // A pronounced nuchal hump and a broad, flat grazing muzzle.
  const head = group(g, 0, 0.932, 0.81)
  head.rotation.x = 0.429
  head.rotation.z = 0.16
  muscles(
    head,
    skin,
    'rhinoHead',
    [
      [0, 0, 0.09, 0.532, 0.596, 0.518],
      [0, 0.022, 0.453, 0.44, 0.415, 0.443],
      [0, -0.093, 0.804, 0.353, 0.348, 0.459],
      [0, -0.07, 1.018, 0.38, 0.311, 0.32],
      [0, -0.181, 1.18, 0.366, 0.197, 0.201],
      [0, 0.192, 0.935, 0.236, 0.14, 0.261],
    ],
    0.095,
    46,
  )
  for (const side of [-1, 1]) {
    const ear = group(head, side * 0.32, 0.413, 0.041)
    ears.push(ear)
    ear.rotation.z = -side * 0.72
    ear.rotation.x = 0.46
    const shell = loft(ear, skin, [
      [0, 0, 0.085, 0.07],
      [0.129, 0, 0.122, 0.08],
      [0.245, 0.018, 0.138, 0.059],
      [0.408, 0.081, 0.078, 0.035],
      [0.48, 0.093, 0.006, 0.005],
    ])
    shell.rotation.x = -Math.PI / 2
    ell(ear, crease, 0, 0.24, 0.043, 0.089, 0.143, 0.036)
    tube(
      ear,
      skin,
      [
        [-0.072, 0.15, 0.045],
        [0, 0.36, -0.007],
        [0.068, 0.24, 0.035],
      ],
      0.016,
    )
    // Eye folds and nostril lips follow the two sides of the muzzle.
    for (let j = 0; j < 3; j++) {
      const v = 0.09 + 0.045 * j
      tube(
        head,
        crease,
        [
          [side * 0.479, v, 0.351],
          [side * 0.43, v - 0.015, 0.515],
          [side * 0.375, v - 0.045, 0.649],
        ],
        0.008,
      )
    }
    ell(head, hoof, side * 0.412, 0.021, 0.608, 0.036, 0.056, 0.065)
    eyes.push(ell(head, eye, side * 0.436, 0.017, 0.608, 0.024, 0.022, 0.042))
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
    tube(
      head,
      skin,
      [
        [side * 0.299, -0.098, 1.285],
        [side * 0.354, -0.036, 1.234],
        [side * 0.323, 0.01, 1.195],
        [side * 0.266, -0.012, 1.263],
      ],
      0.025,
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
  const hornMat = solid(0xc8b89c)
  hornMat.vertexColors = true
  hornMat.map = skin.map
  for (const [z, y, h, r] of [
    [0.571, 0.344, 0.245, 0.146],
    [0.971, 0.219, 0.563, 0.199],
  ]) {
    const horn = loft(head, hornMat, [
      [0, 0, r, r],
      [h * 0.24, -h * 0.025, r * 0.84, r * 0.85],
      [h * 0.71, h * 0.052, r * 0.415, r * 0.48],
      [h, h * 0.16, r * 0.177, r * 0.164],
      [h * 1.025, h * 0.17, 0.002, 0.002],
    ])
    // Dark mineral staining at the base fades into pale worn keratin.
    const pos = horn.geometry.attributes.position
    const shade = []
    for (let k = 0; k < pos.count; k++) {
      const v = pos.getZ(k) / h
      const c =
        0.48 +
        0.55 * T.MathUtils.smoothstep(v, 0, 0.79) +
        0.045 * Math.sin(k * 1.12)
      shade.push(c, c * 0.97, c * 0.92)
    }
    horn.geometry.setAttribute('color', new T.Float32BufferAttribute(shade, 3))
    horn.rotation.x = -Math.PI / 2
    horn.position.set(0, y, z)
  }
  rigidDetails(g, 'rhino-body')
  rigidDetails(head, 'rhino-face')
  return (t) => {
    const breath = Math.sin(t * 1.52)
    ears.forEach((ear, i) => {
      const flick = Math.max(0, Math.cos(t * 1.86 + i * 2.8)) ** 12
      ear.rotation.x = 0.36 + 0.12 * breath + 0.26 * flick
      ear.rotation.y = (i ? 1 : -1) * (0.16 + 0.53 * flick)
    })
    for (const e of eyes) e.scale.y = 0.022 * lidOpening(t, 4.74)
    head.rotation.x = 0.42 + 0.012 * breath
    back.scale.y = 1 + 0.011 * Math.sin(t * 1.52)
    head.rotation.y = 0.021 * Math.sin(t * 0.83)
  }
}

// Reuse the same surface samples across the troop. Short guard hairs follow
// the shape of the chest and sweep backwards along the sides of the skull.
const guardHairs = new Map()
const guardMat = new T.MeshLambertMaterial({ vertexColors: true })
function macaqueFur(mesh, head) {
  if (!guardHairs.has(head)) {
    let state = head ? 2257 : 4409
    const random = () => (state = (state * 16807) % 2147483647) / 2147483647
    const sampler = new MeshSurfaceSampler(mesh)
      .setRandomGenerator(random)
      .build()
    const p = new V(),
      n = new V(),
      d = new V(),
      cross = new V(),
      c = new T.Color()
    const xyz = [],
      normal = [],
      rgb = []
    for (let i = 0; i < (head ? 2600 : 5000); i++) {
      sampler.sample(p, n)
      if (head && p.z > 0.095 && Math.abs(p.x) < 0.126 && p.y < 0.102) continue
      const cheek = head && Math.abs(p.x) > 0.104 && p.z > 0.015 && p.y < 0.11
      if (head) d.set(0.85 * p.x, cheek ? -0.85 : -0.38, -0.71)
      else d.set(p.x * 0.78, -1, -0.025)
      d.addScaledVector(n, -d.dot(n))
      d.x += random() * 0.38 - 0.19
      d.z += random() * 0.4 - 0.2
      cross
        .crossVectors(n, d)
        .normalize()
        .multiplyScalar((head ? 0.00135 : 0.00225) * (0.6 + random()))
      d.normalize()
        .addScaledVector(n, 0.16 + random() * 0.38)
        .multiplyScalar((head ? 0.018 : 0.027) * (0.52 + random()))
      const silver = !head && p.z > 0.092 && p.y > 0.25 && Math.abs(p.x) < 0.14
      c.setHex(
        cheek ? 0xc6ad89 : silver ? 0xa3947c : head ? 0x71563c : 0x81674b,
      )
      c.multiplyScalar(0.52 + random() * 0.54)
      for (const k of [1, -1, 0]) {
        const w = k === 0 ? 1.14 : 0.86
        xyz.push(
          p.x + (k ? cross.x * k : d.x),
          p.y + (k ? cross.y * k : d.y),
          p.z + (k ? cross.z * k : d.z),
        )
        normal.push(n.x, n.y, n.z)
        rgb.push(c.r * w, c.g * w, c.b * w)
      }
    }
    const g = new T.BufferGeometry()
    for (const [key, arr] of [
      ['position', xyz],
      ['normal', normal],
      ['color', rgb],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(arr, 3))
    guardHairs.set(head, g)
  }
  // The underlying blended volumes have oblique UVs. Use an upward facing
  // mapping here to avoid a whorl of stretched texture at the shoulders.
  const { position: p, uv } = mesh.geometry.attributes
  if (!mesh.geometry.userData.furUV) {
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, 1.48 * p.getX(i) + 0.29 * p.getZ(i), p.getY(i) * 1.23)
    mesh.geometry.userData.furUV = true
  }
  const hair = new T.Mesh(guardHairs.get(head), guardMat)
  hair.receiveShadow = true
  // LOD accounts for optical zoom. At a normal viewing distance the
  // underlying diffuse texture is enough to represent the fine coat.
  const detail = new T.LOD()
  detail.addLevel(hair, 0)
  detail.addLevel(new T.Group(), 4, 0.08)
  mesh.add(detail)
}

function macaque(g, skin) {
  const juvenile = g.scale.x < 0.85
  const face = solid(juvenile ? 0xdba185 : 0xc7856b)
  const fur = solid(0xb29a7f)
  const shadow = solid(0x64392b)
  skin = skin.clone()
  skin.color.setHex(juvenile ? 0x977250 : 0x93765b)
  fur.map = skin.map
  const base = group(g, 0, 0, 0)
  base.scale.setScalar(0.7)
  const body = group(base, 0, 0.036, 0)
  const torso = muscles(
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
  tintSkin(torso, (x, y, z) => {
    const bib = T.MathUtils.smoothstep(z - 0.43 * Math.abs(x), 0.039, 0.134)
    return [1 + 0.82 * bib, 1 + 1.11 * bib, 0.93 + 1.37 * bib]
  })
  const head = group(body, 0, 0.666, 0.109)
  head.scale.setScalar(juvenile ? 0.91 : 0.79)
  const skull = muscles(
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
  tintSkin(skull, (x, y, z) => {
    const cheek = T.MathUtils.smoothstep(Math.abs(x), 0.08, 0.17)
    const cap = 1 - 0.29 * T.MathUtils.smoothstep(y, 0.06, 0.19)
    return [cap + 0.67 * cheek, cap + 0.8 * cheek, cap + cheek]
  })
  macaqueFur(torso, false)
  macaqueFur(skull, true)
  const mask = muscles(
    head,
    face,
    'macaque-muzzle',
    [
      [0, -0.025, 0.134, 0.129, 0.126, 0.061],
      [0, -0.083, 0.178, 0.094, 0.073, 0.067],
      [0, -0.035, 0.186, 0.041, 0.068, 0.046],
      [0, -0.056, 0.223, 0.045, 0.024, 0.026],
      ...[-1, 1].map((s) => [s * 0.07, 0.025, 0.154, 0.058, 0.053, 0.039]),
    ],
    0.021,
    28,
  )
  tintSkin(mask, (x, y, z) => {
    const eyeSocket = Math.exp(
      -(((Math.abs(x) - 0.062) / 0.038) ** 2 + ((y - 0.014) / 0.032) ** 2),
    )
    const muzzle =
      T.MathUtils.smoothstep(z, 0.175, 0.22) *
      T.MathUtils.smoothstep(-y, 0.05, 0.125)
    return [
      1.25 - 0.71 * eyeSocket,
      0.92 - 0.66 * eyeSocket + 0.66 * muzzle,
      0.89 - 0.56 * eyeSocket + 0.48 * muzzle,
    ]
  })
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
  const eyes = []
  const side = Math.sin(g.rotation.y * 6) >= 0 ? 1 : -1
  let forearm
  for (const s of [-1, 1]) {
    ell(head, face, s * 0.164, 0, 0.013, 0.041, 0.059, 0.034)
    ell(head, shadow, s * 0.172, -0.004, 0.039, 0.024, 0.041, 0.012)
    ell(head, shadow, s * 0.063, 0.008, 0.187, 0.042, 0.029, 0.012)
    eyes.push(ell(head, eye, s * 0.059, 0.015, 0.196, 0.021, 0.015, 0.013))
    ell(head, shadow, s * 0.018, -0.056, 0.247, 0.011, 0.007, 0.006, -s * 0.24)
    tube(
      head,
      fur,
      [
        [s * 0.003, 0.052, 0.189],
        [s * 0.048, 0.062, 0.186],
        [s * 0.092, 0.058, 0.165],
        [s * 0.125, 0.039, 0.135],
      ],
      0.014,
    )
    tube(
      head,
      face,
      [
        [s * 0.033, 0.008, 0.194],
        [s * 0.059, -0.008, 0.197],
        [s * 0.091, 0.004, 0.181],
      ],
      0.007,
    )
    tube(
      head,
      face,
      [
        [s * 0.018, -0.119, 0.238],
        [s * 0.048, -0.111, 0.232],
        [s * 0.064, -0.101, 0.219],
      ],
      0.005,
    )
    // Pale outward-pointing cheek tufts frame the bare red face.
    for (let i = 0; i < 4; i++) {
      ell(
        head,
        fur,
        s * (0.114 + i * 0.009),
        -0.069 + i * 0.027,
        0.113,
        0.024,
        0.068,
        0.027,
        -s * 0.45,
      )
    }
    ell(body, hoof, s * 0.171, 0.007, 0.176, 0.059, 0.041, 0.099)
    for (let j = 0; j < 4; j++)
      ell(
        body,
        hoof,
        s * (0.135 + j * 0.021),
        0.008,
        0.258,
        0.012,
        0.018,
        0.032,
      )
    const elbow = group(body, s * 0.217, 0.373, 0.07)
    if (s === side) forearm = elbow
    tube(
      body,
      skin,
      [
        [s * 0.137, 0.522, 0.026],
        [s * 0.201, 0.455, 0.044],
        [s * 0.217, 0.373, 0.07],
      ],
      0.06,
    )
    tube(
      elbow,
      skin,
      [
        [0, 0.015, 0],
        [-s * 0.004, -0.107, 0.076],
        [-s * 0.067, -0.242, 0.205],
      ],
      0.049,
    )
    ell(elbow, hoof, -s * 0.067, -0.24, 0.207, 0.04, 0.041, 0.052)
    for (let j = 0; j < 4; j++)
      ell(
        elbow,
        hoof,
        s * (-0.091 + j * 0.015),
        -0.272,
        0.241,
        0.007,
        0.039,
        0.011,
      )
    rigidDetails(elbow, 'macaque-hand' + s)
  }
  const tail = group(base, 0, 0.144, -0.164)
  tube(
    tail,
    skin,
    [
      [0, 0, 0],
      [0.017, -0.088, -0.141],
      [0.165, -0.122, -0.259],
      [0.334, -0.121, -0.224],
    ],
    0.028,
  )
  rigidDetails(body, 'macaque-body')
  rigidDetails(head, 'macaque-head')
  return (t) => {
    const feed = T.MathUtils.smoothstep(Math.sin(0.731 * t), 0.42, 0.88)
    const glance = 0.5 * (1 + Math.tanh(3 * Math.sin(0.863 * t)))
    head.rotation.y = (glance - 0.5) * 1.15 * (1 - feed) + side * 0.11 * feed
    head.rotation.x = 0.116 + 0.083 * Math.sin(1.57 * t) + 0.241 * feed
    body.rotation.x = 0.014 + 0.029 * Math.cos(1.91 * t) + 0.053 * feed
    forearm.rotation.x = -1.48 * feed
    forearm.rotation.z = side * 0.35 * feed
    tail.rotation.y = 0.17 * Math.sin(1.6 * t)
    for (const e of eyes) e.scale.y = 0.015 * lidOpening(t, 3.11)
  }
}

function elephant(g, skin) {
  const calf = g.scale.x < 0.8
  skin = skin.clone()
  skin.color.setHex(calf ? 0xb1a598 : 0x98938e)
  skin.bumpScale = 0.026
  const nails = solid(0x968578),
    shadows = []
  const masses = [
    [0, 1.855, -0.305, 0.833, 0.987, 1.409],
    [0, 1.925, 0.638, 0.799, 0.874, 0.944],
    [0, 2.152, 1.045, 0.643, 0.705, 0.589],
  ]
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const x = side * 0.528,
        z = end * 0.97 + end * side * 0.117
      masses.push(
        [x, 1.59, z, 0.336, 0.846, 0.397],
        [x, 0.929, z, 0.241, 0.663, 0.276],
        [x, 0.426, z + 0.021, 0.228, 0.432, 0.255],
        [x, 0.165, z + 0.064, 0.265, 0.224, 0.297],
      )
      shadows.push([x, z + 0.064, 0.49, 0.568])
      for (let j = 0; j < (end === 1 ? 5 : 4); j++) {
        const a = (j - (end === 1 ? 2 : 1.5)) * 0.483
        const nail = ell(
          g,
          nails,
          x + 0.254 * Math.sin(a),
          0.103,
          z + 0.064 + 0.276 * Math.cos(a),
          0.062,
          0.072,
          0.032,
        )
        nail.rotation.y = a
      }
    }
  }
  contactPatches(g, shadows)
  const torso = muscles(g, skin, 'elephant', masses, 0.129, 52)
  tintSkin(torso, (x, y, z) => {
    const ankle = Math.min(1, y * 1.8)
    const joint = Math.exp(-((y - 0.64) ** 2) * 26)
    const flank = Math.exp(-((z - 0.932) ** 2) * 34)
    const shade =
      0.94 +
      0.095 * ankle +
      (0.09 * joint + 0.064 * flank) * Math.cos(59 * y + 12 * x + 12 * z)
    return [shade + 0.22 * (1 - ankle), shade, shade - 0.09 * (1 - ankle)]
  })
  const tail = group(g, 0, 2.104, -1.554)
  tube(
    tail,
    skin,
    [
      [0, 0, 0],
      [0.021, -0.558, -0.229],
      [0.116, -1.487, -0.285],
    ],
    0.026,
  )
  for (let j = -2; j <= 2; j++) {
    tube(
      tail,
      hoof,
      [
        [0.116, -1.46, -0.281],
        [0.115 + j * 0.017, -1.628, -0.3],
        [0.154 + j * 0.025, -1.807 + 0.01 * j, -0.375],
      ],
      0.014,
    )
  }
  rigidDetails(tail, 'elephant-tail')
  const head = group(g, 0, 2.069, 1.358)
  if (calf) head.scale.set(1.09, 1.04, 1.08)
  const skull = muscles(
    head,
    skin,
    'elephantHead',
    [
      [0, 0.002, 0.017, 0.65, 0.731, 0.566],
      [0, 0.118, 0.342, 0.488, 0.569, 0.436],
      [0, -0.299, 0.238, 0.466, 0.408, 0.435],
      [-0.261, 0.56, 0.128, 0.313, 0.356, 0.452],
      [0.261, 0.56, 0.128, 0.313, 0.356, 0.452],
      [0, -0.127, 0.592, 0.343, 0.408, 0.298],
      ...[-1, 1].map((s) => [s * 0.293, -0.324, 0.488, 0.154, 0.202, 0.209]),
    ],
    0.092,
    44,
  )
  tintSkin(skull, (x, y, z) => {
    const q = Math.abs(x)
    const shadow = Math.exp(-((q - 0.447) ** 2 + (y + 0.012) ** 2) * 48)
    const freckles =
      !calf &&
      q < 0.371 &&
      z > 0.545 &&
      Math.sin(x * 141 + y * 223 + z * 223) > 0.62
    const v = 1 - 0.36 * shadow + 0.04 * Math.sin(y * 88 - 3 * z)
    return [v + (freckles ? 0.56 : 0), v, v * 0.95]
  })
  const eyes = [],
    ears = []
  for (const s of [-1, 1]) {
    ears.push(elephantEar(head, skin, s, calf))
    const socket = group(head, s * 0.45, 0.025, 0.488)
    socket.rotation.y = s * 0.86
    ell(socket, hoof, 0, 0, 0, 0.075, 0.048, 0.033)
    eyes.push(ell(socket, eye, 0, 0.001, 0.022, 0.048, 0.025, 0.03))
    for (const d of [-1, 1]) {
      tube(
        socket,
        skin,
        [
          [-0.092, -0.004, 0],
          [0, d * 0.035, 0.04],
          [0.087, -0.006, 0.001],
        ],
        0.013,
      )
    }
    tube(
      socket,
      skin,
      [
        [-0.119, 0.024, -0.012],
        [-0.027, 0.078, 0.043],
        [0.023, 0.074, 0.05],
        [0.117, 0.031, -0.012],
      ],
      0.023,
    )
    rigidDetails(socket, 'elephant-socket')
    if (!calf) {
      const tusk = loft(head, ivory, [
        [0, 0, 0.078, 0.079],
        [0.17, -0.104, 0.069, 0.067],
        [0.32, -0.168, 0.053, 0.051],
        [0.5, -0.203, 0.037, 0.035],
        [0.671, -0.198, 0.017, 0.016],
        [0.751, -0.173, 0.001, 0.001],
      ])
      tusk.position.set(s * 0.286, -0.354, 0.524)
      tusk.rotation.y = s * 0.166
      tusk.rotation.x = 0.15
    }
  }
  rigidDetails(g, 'elephant-feet')
  rigidDetails(head, 'elephant-tusks')
  const trunk = articulatedTrunk(head, skin, calf)
  trunk(0)
  return (t) => {
    const breath = Math.sin(1.52 * t)
    torso.scale.y = 1 + 0.004 * breath
    head.rotation.y = 0.213 * Math.sin(t * 0.57)
    head.rotation.x = 0.029 * breath - 0.026
    head.rotation.z = 0.027 * Math.sin(0.863 * t)
    tail.rotation.z = 0.279 * Math.sin(t * 1.79) + 0.213 * Math.sin(t * 0.69)
    trunk(t)
    for (const e of eyes) e.scale.y = 0.025 * lidOpening(t, 5.02)
    ears.forEach((ear, i) => {
      const flick = Math.max(0, Math.sin(t * 1.21 + 0.256 * i)) ** 4
      ear.rotation.y =
        (i ? 1 : -1) * (0.58 - 0.74 * flick + 0.064 * Math.sin(t * 2.64 + i))
      ear.rotation.z = (i ? 1 : -1) * (0.041 * breath + 0.072 * flick)
    })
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

function polyCenter(pts) {
  return [
    pts.reduce((s, p) => s + p[0], 0) / pts.length,
    pts.reduce((s, p) => s + p[1], 0) / pts.length,
  ]
}

// Triangulate the surveyed outline first. Midpoint subdivision retains the
// perimeter exactly, including narrow notches that a rectangular grid lost.
function buildPolyFloor(parent, pts, mat, yOffset = 0.08) {
  const pos = [],
    uv = [],
    colors = []
  function fill(a, b, c) {
    const length = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1])
    const ab = length(a, b),
      bc = length(b, c),
      ca = length(c, a)
    if (Math.max(ab, bc, ca) > 3) {
      if (bc > ab && bc >= ca) [a, b, c] = [b, c, a]
      else if (ca > ab && ca >= bc) [a, b, c] = [c, a, b]
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      fill(a, m, c)
      fill(m, b, c)
      return
    }
    for (const [x, z] of [a, c, b]) {
      pos.push(x, height(x, z) + yOffset, z)
      uv.push(x, -z)
      const q =
        0.82 +
        0.07 * Math.sin(x * 1.17 + Math.cos(z * 1.3)) +
        0.07 * Math.cos(0.85 * z - x)
      const wear =
        0.92 +
        0.08 * Math.sin(x * 0.63 + Math.sin(z * 0.52) * 2.1) +
        0.085 * Math.cos(z * 0.62 + x * 0.17)
      colors.push(q * wear * 1.12, q * wear * 1.07, q * wear)
    }
  }
  for (const face of T.ShapeUtils.triangulateShape(
    pts.map((p) => new T.Vector2(...p)),
    [],
  ))
    fill(...face.map((i) => pts[i]))
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  mat.vertexColors = true
  return put(parent, geo, mat, 0, 0, 0)
}

// Soft ground contact beneath animals, also visible on the low shadow tier.
function contactShadow(parent, x, z, w, d, yaw) {
  const g = new T.RingGeometry(0.001, 1, 26, 6).rotateX(-Math.PI / 2)
  const v = g.attributes.position,
    colors = []
  for (let i = 0; i < v.count; i++) {
    const f = Math.hypot(v.getX(i), v.getZ(i))
    colors.push(0.09, 0.05, 0.022, 0.48 * (1 - f * f) ** 3)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  const mesh = put(
    parent,
    g,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
    x,
    height(x, z) + 0.078,
    z,
  )
  mesh.scale.set(w, 1, d)
  mesh.rotation.y = yaw
  mesh.castShadow = mesh.receiveShadow = false
}

// Build realistic fence / retaining curb following exact OSM polygon vertices.
function buildPolyFence(
  parent,
  pts,
  {
    curbMat,
    railMat,
    curbH = 0.55,
    fenceH = 1.25,
    rails = 2,
    spacing = 3.2,
    thickness = 1,
  },
) {
  const curbParts = []
  const railParts = []
  const postGeo = new T.CylinderGeometry(
    0.08 * thickness,
    0.1 * thickness,
    fenceH + 0.16,
    8,
  )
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
      curb.translate(
        (x0 + x1) * 0.5,
        (y0 + y1) * 0.5 + curbH * 0.5 - 0.22,
        (z0 + z1) * 0.5,
      )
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
        const rg = new T.CylinderGeometry(
          0.055 * thickness,
          0.055 * thickness,
          dir.length() + 0.04,
          7,
        )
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
  // A blink or trunk deformation only needs new geometry at viewing
  // distance. Sample absolute time on re-entry, including after a map jump.
  function animate(x, z, update, phase = 0) {
    animations.push((time, camera) => {
      if (
        !camera ||
        (camera.position.x - x) ** 2 + (camera.position.z - z) ** 2 < 110 ** 2
      )
        update(time + phase)
    })
  }
  animate(...MONKEY_HILL.center, monkeyStudy(scene, null, macaque))

  const sand = grain('sand')
  sand.repeat.set(3, 3)
  const wood = grain('bark')
  const sandMat = habitatSurface('dirt_floor', 2.07, 0xddcbb3, 0.56)
  const soilMat = habitatSurface('forest_ground_04', 3.15, 0xffefda, 0.88)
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
  buildPolyFloor(eleGroup, ENCLOSURES.elephant_main.pts, sandMat, 0.06)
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
    new T.MeshStandardMaterial({
      color: 0x456160,
      roughness: 0.14,
      metalness: 0.12,
    }),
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
    outcrop(
      eleGroup,
      boulderMat,
      rx,
      height(rx, rz),
      rz,
      1.9,
      1.2 + (i % 3) * 0.4,
      1.5,
      i * 3.1,
    )
  }
  const elePoses = [
    [-238.75, -154.1, -0.78, 1],
    [-229.25, -151.7, 0.53, 0.96],
    [-234.7, -151.8, -0.28, 0.59], // calf
  ]
  for (const [x, z, yaw, sc] of elePoses) {
    const g = group(eleGroup, x, height(x, z) + 0.04, z)
    g.rotation.y = yaw + Math.PI // face north toward avenue viewer
    g.scale.setScalar(sc)
    contactShadow(eleGroup, x, z, 2.05 * sc, 3.7 * sc, g.rotation.y)
    g.userData.subject = {
      stop: 'elephant',
      center: 1.28,
      zoom: sc < 0.8 ? 5.5 : 3.2,
    }
    const anim = elephant(g, eleSkin)
    animate(x, z, anim, x * 0.1)
  }
  // Elephant west yard
  buildPolyFloor(eleGroup, ENCLOSURES.elephant_west.pts, soilMat, 0.06)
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
  animate(ewX, ewZ, ewAnim, 2.4)

  // 3. Rhino Enclosure (way/1205146733, 1,316 m2) — faux-log fence matching reference photo
  const rhGroup = group(scene, 0, 0, 0)
  const rhSkin = solid(0xdec7ac)
  rhSkin.map = rhSkin.bumpMap = hide(false)
  rhSkin.bumpScale = 0.045
  buildPolyFloor(rhGroup, ENCLOSURES.rhino.pts, sandMat, 0.06)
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
    const rx = rcX - 11 + i * 6.2,
      rz = rcZ - 8
    outcrop(
      rhGroup,
      boulderMat,
      rx,
      height(rx, rz),
      rz,
      1.8,
      1.05 + (i % 2) * 0.4,
      1.5,
      11 + i,
    )
  }
  // Resting rhino facing south toward visitor viewpoint (77.3, -49.5)
  const r1 = group(
    rhGroup,
    rcX + 0.8,
    height(rcX + 0.8, rcZ + 6.5) + 0.04,
    rcZ + 6.5,
  )
  r1.rotation.y = -0.97
  contactShadow(rhGroup, rcX + 0.8, rcZ + 6.5, 1.52, 2.65, r1.rotation.y)
  r1.userData.subject = { stop: 'rhino', center: 0.64, zoom: 4.6 }
  const rAnim1 = restingRhino(r1, rhSkin)
  animate(rcX, rcZ, rAnim1)
  const r2 = group(
    rhGroup,
    rcX - 7.5,
    height(rcX - 7.5, rcZ + 1.5) + 0.04,
    rcZ + 1.5,
  )
  r2.rotation.y = 1.06
  contactShadow(rhGroup, rcX - 7.5, rcZ + 1.5, 1.52, 2.65, r2.rotation.y)
  r2.scale.setScalar(0.92)
  r2.userData.subject = { stop: 'rhino', center: 0.64, zoom: 5.1 }
  const rAnim2 = restingRhino(r2, rhSkin)
  animate(rcX, rcZ, rAnim2, 3.1)

  // 4. Giraffe Enclosure (way/1152830551, 1,307 m2)
  const gfGroup = group(scene, 0, 0, 0)
  const gfMat = new T.MeshStandardMaterial({
    map: giraffeHide(),
    roughness: 0.85,
  })
  const turf = groundMaterial()
  turf.color.setRGB(0.89, 1.38, 0.88)
  turf.map.repeat.set(1 / 6, 1 / 6)
  turf.normalMap.repeat.set(1 / 6, 1 / 6)
  buildPolyFloor(gfGroup, ENCLOSURES.giraffe.pts, turf, 0.06)
  buildPolyFence(gfGroup, ENCLOSURES.giraffe.pts, {
    curbMat: stoneCurb,
    railMat: new T.MeshStandardMaterial({
      color: 0xc9c1ac,
      roughness: 0.72,
      metalness: 0.22,
    }),
    curbH: 0.24,
    fenceH: 1.22,
    thickness: 0.57,
    rails: 3,
    spacing: 2.8,
  })
  const [gcX, gcZ] = polyCenter(ENCLOSURES.giraffe.pts)
  for (const [dx, dz, yaw, sc] of [
    [-3.9, 0.3, 1.12, 1.0],
    [1.9, -3.7, -1.15, 0.94],
    [5.9, 2.1, -0.84, 0.72],
  ]) {
    const gg = group(
      gfGroup,
      gcX + dx,
      height(gcX + dx, gcZ + dz) + 0.05,
      gcZ + dz,
    )
    gg.rotation.y = yaw
    gg.scale.setScalar(sc)
    contactShadow(gfGroup, gg.position.x, gg.position.z, 1.45, 2.3, yaw)
    gg.userData.subject = {
      stop: 'giraffe',
      center: 2.48,
      zoom: sc < 0.85 ? 3.1 : 2,
    }
    const ga = giraffe(gg, gfMat)
    animate(gcX, gcZ, ga, dx)
  }

  // 5. Carnivore Enclosures (猛兽区: white tiger & African lion)
  const caGroup = group(scene, 0, 0, 0)
  ENCLOSURES.carnivore.forEach((enc, idx) => {
    buildPolyFloor(caGroup, enc.pts, soilMat, 0.06)
    buildPolyFence(caGroup, enc.pts, {
      curbMat: stoneCurb,
      railMat: steelMat,
      curbH: 0.6,
      fenceH: 2.65,
      rails: 1,
      spacing: 3.0,
    })
    const [cx, cz] = [
      [-28, -106],
      [-85, -135.2],
      [-132, -143],
      [-178, -144],
    ][idx]
    outcrop(
      caGroup,
      boulderMat,
      cx + 6,
      height(cx + 6, cz + 3),
      cz + 3,
      2.6,
      1.8,
      2.1,
      idx * 7 + 3,
    )
    const cat = group(caGroup, cx, height(cx, cz) + 0.06, cz)
    if (idx === 1 || idx === 2)
      cat.userData.subject = {
        stop: idx === 1 ? 'tiger' : 'lion',
        center: 0.65,
        zoom: idx === 1 ? 7.1 : 5.5,
      }
    cat.rotation.y = [2.26, 2.29, -2.23, 2.68][idx]
    contactShadow(caGroup, cx, cz, 1, 2.04, cat.rotation.y)
    const anim = bigCat(cat, idx < 2 ? 0xe7dfd2 : 0xc99c62, idx < 2)
    animate(cx, cz, anim, idx * 1.4)
  })

  // 6. Panda/Red Panda House yard (way/1152830484)
  buildPolyFloor(scene, ENCLOSURES.panda.pts, soilMat, 0.06)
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
