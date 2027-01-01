import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { height } from './park.js'

const V = T.Vector3
const tau = Math.PI * 2
const loader = new T.TextureLoader().setPath(import.meta.env.BASE_URL)
function texture(name, normal = false) {
  const tex = loader.load(name)
  tex.colorSpace = normal ? T.NoColorSpace : T.SRGBColorSpace
  tex.anisotropy = 4
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}

// Mipmapped wire diamonds remain readable at binocular magnifications without
// introducing thousands of thin shadow casters. One repeat spans 1.28 m.
function wire() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 512
  const c = tile.getContext('2d')
  for (const sign of [-1, 1]) {
    for (let x = -512; x <= 1024; x += 64) {
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x + sign * 512, 512)
      c.strokeStyle = '#27312e'
      c.lineWidth = 3
      c.stroke()
      c.strokeStyle = '#54615c'
      c.lineWidth = 0.8
      c.stroke()
    }
  }
  const tex = new T.CanvasTexture(tile)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

// Make closed, tapered sections along each fallen trunk, retaining a ragged
// cut rather than a flat cylinder. Bark follows the stem in metre space.
function stem(bark, wood, start, end, base, tip, bend, phase) {
  const n = 18,
    count = 12
  const axis = end.clone().sub(start)
  const length = axis.length()
  axis.normalize()
  const across = new V(0, 1, 0).cross(axis).normalize()
  const up = new V().crossVectors(axis, across)
  const pos = [],
    uv = [],
    color = [],
    tri = []
  const at = (t) =>
    start
      .clone()
      .lerp(end, t)
      .addScaledVector(across, bend * Math.sin(Math.PI * t))
      .addScaledVector(up, 0.57 * bend * Math.sin(Math.PI * t))
  for (let i = 0; i <= count; i++) {
    const t = i / count
    const center = at(t)
    const rad = base + (tip - base) * t
    for (let j = 0; j <= n; j++) {
      const a = (j * tau) / n
      const r =
        rad *
        (1 +
          0.065 * Math.sin(4 * a + 3 * t + phase) +
          0.034 * Math.sin(a * 7 + phase))
      const p = center
        .clone()
        .addScaledVector(across, r * Math.cos(a))
        .addScaledVector(up, r * Math.sin(a))
      if (i === 0 || i === count)
        p.addScaledVector(axis, 0.033 * Math.sin(5 * a + phase))
      pos.push(...p)
      uv.push(((j / n) * base * tau) / 1.1, (t * length) / 1.58)
      const k = 0.48 + 0.42 * Math.sin(a) + 0.1 * Math.sin(6 * a + phase)
      color.push(0.27 + 0.68 * k, 0.21 + 0.61 * k, 0.16 + 0.53 * k)
      if (i && j < n) {
        const b = i * (n + 1) + j
        tri.push(b - n - 1, b - n, b, b, b - n, b + 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(tri)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.computeVertexNormals()
  bark.push(g)
  for (const i of [0, count]) {
    const center = at(i / count)
    for (let j = 0; j < n; j++) {
      const b = i * (n + 1) + j
      const a = (j * tau) / n
      wood.pos.push(...center, ...pos.slice(3 * b, 3 * b + 6))
      wood.uv.push(
        0.5,
        0.5,
        0.5 + 0.5 * Math.cos(a),
        0.5 + 0.5 * Math.sin(a),
        0.5 + 0.5 * Math.cos(a + tau / n),
        0.5 + 0.5 * Math.sin(a + tau / n),
      )
    }
  }
  return at
}

function endGrain() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 256
  const c = tile.getContext('2d')
  c.fillStyle = '#926b42'
  c.fillRect(0, 0, 256, 256)
  for (let i = 1; i <= 50; i++) {
    const r = 2.6 * i
    c.beginPath()
    for (let j = 0; j <= 64; j++) {
      const a = (j * tau) / 64
      const d =
        r * (1 + 0.02 * Math.sin(a * 7) + 0.025 * Math.sin(a * 3 + i * 0.03))
      c.lineTo(126 + d * Math.cos(a), 129 + d * Math.sin(a))
    }
    c.lineWidth = i > 45 ? 4 : 0.6 + 0.5 * Math.sin(i * 4)
    c.strokeStyle = i > 45 ? '#432f21' : '#4a3725aa'
    c.stroke()
  }
  for (let j = 0; j < 6; j++) {
    const a = j * 2.39
    c.beginPath()
    c.moveTo(128 + Math.cos(a) * 135, 128 + Math.sin(a) * 135)
    c.lineTo(129 + Math.cos(a) * (68 + j * 7), 132 + Math.sin(a) * (68 + j * 7))
    c.strokeStyle = '#342419'
    c.lineWidth = 2
    c.stroke()
  }
  const tex = new T.CanvasTexture(tile)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

export function catYards(scene, frame) {
  const walls = [],
    screens = [],
    bark = [],
    wood = { pos: [], uv: [] }
  const steel = 0x3d4944
  function edge([ax, az], [bx, bz]) {
    const dx = bx - ax,
      dz = bz - az,
      len = Math.hypot(dx, dz)
    // The marked polygons run clockwise in the local ground plane.
    // Leave the north-facing viewing panels open for the camera.
    if (dx / len < -0.48) return
    const turns = -Math.atan2(dz, dx)
    const orientation = new T.Quaternion().setFromAxisAngle(
      new V(0, 1, 0),
      turns,
    )
    const y = height(ax, az)
    const point = (t, h, inset = 0) =>
      new V(
        ax + t * dx + (dz / len) * inset,
        y + h,
        az + t * dz - (dx / len) * inset,
      )
    const bays = Math.max(1, Math.round(len / 3))
    const plinth = new T.BoxGeometry(len + 0.04, 1.13, 0.39)
    const uv = plinth.attributes.uv
    const pos = plinth.attributes.position
    for (let k = 0; k < pos.count; k++)
      uv.setXY(k, (pos.getX(k) + len / 2) / 3.25, (pos.getY(k) + 0.566) / 3.25)
    plinth.rotateY(turns).translate(...point(0.5, 0.38))
    walls.push(plinth)
    frame.box(
      0x797869,
      ...point(0.5, 0.95),
      len + 0.04,
      0.09,
      0.455,
      orientation,
    )
    for (let i = 0; i <= bays; i++) {
      const t = i / bays
      frame.box(0x606661, ...point(t, 1.07), 0.185, 0.16, 0.185, orientation)
      frame.beam(steel, 0.043, point(t, 2.64), point(t, 3.22, 0.46))
      for (const h of [1.23, 2.4])
        frame.box(0x6f7670, ...point(t, h), 0.21, 0.075, 0.19, orientation)
      if (i === bays) continue
      if (i === 0 || i === bays - 1)
        frame.beam(steel, 0.028, point(t, 1.03), point((i + 1) / bays, 2.61))
      if (i % 2 === 1)
        frame.box(
          0x67675d,
          ...point(t, 0.46, 0.194),
          0.068,
          0.94,
          0.048,
          orientation,
        )
    }
    for (const h of [1.075, 2.36])
      frame.beam(steel, 0.026, point(0, h), point(1, h))
    for (const t of [0.33, 0.66, 1])
      frame.beam(
        steel,
        t === 1 ? 0.026 : 0.012,
        point(0, 2.65 + 0.57 * t, 0.46 * t),
        point(1, 2.65 + 0.57 * t, 0.46 * t),
      )
    const panel = new T.PlaneGeometry(len, 1.66)
    const uvGrid = panel.attributes.uv
    for (let k = 0; k < uvGrid.count; k++)
      uvGrid.setXY(
        k,
        (uvGrid.getX(k) * len) / 1.28,
        (uvGrid.getY(k) * 1.66) / 1.28,
      )
    panel.rotateY(turns).translate(...point(0.5, 1.82, 0.014))
    screens.push(panel)
  }
  return {
    build(enc, x, y, z, i) {
      enc.pts.forEach((a, j) => edge(a, enc.pts[(j + 1) % enc.pts.length]))
      const at = stem(
        bark,
        wood,
        new V(x - 2.1, y + 0.326, z - 2),
        new V(x + 4.2, y + 0.274, z - 3.6),
        0.337,
        0.217,
        0.14,
        1.82 * i,
      )
      for (const [t, dx, dy, dz] of [
        [0.18, 0.36, 0.43, -0.3],
        [0.62, -0.21, 0.61, 0.32],
        [0.77, 0.26, 0.22, 0.55],
      ]) {
        const p = at(t)
        stem(
          bark,
          wood,
          p,
          p.clone().add(new V(dx, dy, dz)),
          0.143,
          0.065,
          0.035,
          t * 11,
        )
      }
    },
    finish() {
      function add(geometry, material, cast = true) {
        const mesh = new T.Mesh(geometry, material)
        mesh.castShadow = cast
        mesh.receiveShadow = true
        scene.add(mesh)
      }
      const concrete = texture('karst/cracked_concrete_wall_diff_1k.jpg')
      add(
        mergeGeometries(walls),
        new T.MeshStandardMaterial({
          map: concrete,
          bumpMap: concrete,
          bumpScale: 0.028,
          color: 0xb2ae9d,
          roughness: 0.96,
        }),
      )
      add(
        mergeGeometries(screens),
        new T.MeshLambertMaterial({
          map: wire(),
          transparent: true,
          side: T.DoubleSide,
          depthWrite: false,
          forceSinglePass: true,
        }),
        false,
      )
      add(
        mergeGeometries(bark),
        new T.MeshStandardMaterial({
          map: texture('forest/oak_color_1k.jpg'),
          normalMap: texture('forest/oak_normal_1k.jpg', true),
          normalScale: new T.Vector2(0.72, 0.72),
          roughness: 0.92,
          vertexColors: true,
        }),
      )
      const grain = new T.BufferGeometry()
      grain.setAttribute('position', new T.Float32BufferAttribute(wood.pos, 3))
      grain.setAttribute('uv', new T.Float32BufferAttribute(wood.uv, 2))
      grain.computeVertexNormals()
      add(
        grain,
        new T.MeshLambertMaterial({ map: endGrain(), side: T.DoubleSide }),
        false,
      )
      for (const g of [...walls, ...screens, ...bark]) g.dispose()
    },
  }
}
