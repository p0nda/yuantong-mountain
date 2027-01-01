import {
  plazaPavers,
  plasterBand,
  stucco,
  storefront,
  lanterns,
} from './entrance-details.js'
import * as T from 'three'
import { MONUMENTS } from './park-data.js'
import { plazaLevel, height } from './park.js'

// Lettering is rendered locally, without embedding reference photos.
export function letters(
  parent,
  text,
  at,
  width,
  height,
  color,
  angle = 0,
  vertical = false,
) {
  const c = document.createElement('canvas')
  c.width = vertical ? 160 : Math.min(2048, 192 * text.length)
  c.height = vertical ? 160 * text.length : 198
  const ctx = c.getContext('2d')
  ctx.font =
    'bold ' + (vertical ? 134 : 166) + 'px KaiTi, "Noto Serif CJK SC", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const gradient = ctx.createLinearGradient(0, 0, 0, c.height)
  gradient.addColorStop(0, '#fff9d6')
  gradient.addColorStop(0.4, color)
  gradient.addColorStop(1, color)
  if (text === '昆明动物园') {
    gradient.addColorStop(0.49, '#ffe999')
    gradient.addColorStop(0.54, '#bc791e')
    gradient.addColorStop(0.83, '#ffe492')
  }
  ctx.fillStyle = gradient
  ctx.lineWidth = 5
  ctx.strokeStyle = '#663817'
  Array.from(text).forEach((s, j) => {
    const a = (j + 0.5) / text.length
    const x = c.width * (vertical ? 0.5 : a),
      y = c.height * (vertical ? a : 0.52)
    ctx.save()
    ctx.translate(x, y)
    if (text === '昆明动物园') ctx.transform(0.49, 0, -0.076, 1, 0, 0)
    ctx.strokeText(s, 0, 0)
    ctx.fillText(s, 0, 0)
    ctx.restore()
  })
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const m = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshStandardMaterial({
      map,
      alphaTest: 0.3,
      side: T.DoubleSide,
      roughness: 0.43,
      emissiveMap: map,
      emissive: 0x715632,
      emissiveIntensity: 0.55,
    }),
  )
  m.position.set(...at)
  m.rotation.y = angle
  m.castShadow = true
  parent.add(m)
}

// Compare the 2022 and 2024 front views. Retain the three structural bays,
// stepped parapet, gilt roof letters and red lanterns. Omit event banners.
export function buildEntrance(scene, parts, material, stone) {
  const [x, z] = MONUMENTS.gates.east_outer.pos
  const root = new T.Group()
  root.position.set(x, plazaLevel, z)
  root.rotation.y = 0.115
  scene.add(root)
  const b = parts(root, material),
    p = parts(root, stone)
  const pale = 0xf8f4df,
    trim = 0xe3d8c0,
    iron = 0x413d35,
    bronze = 0xa38447
  plazaPavers(root)
  const render = stucco(root, parts)
  const scroll = plasterBand(root)
  lanterns(root, b)
  for (const dx of [-9.75, -3.25, 3.25, 9.75]) {
    render.box(pale, dx, 3.78, 0, 0.75, 5.16, 3.4)
    for (const side of [-1, 1]) {
      render.box(0xf0ede7, dx, 3.91, side * 1.73, 0.55, 3.98, 0.115)
      p.box(0xe4ddd0, dx, 1.68, side * 1.72, 0.88, 0.94, 0.29)
      b.box(0x6a625a, dx, 1.32, side * 1.78, 0.95, 0.14, 0.3)
      b.box(0x8b7d68, dx, 2.02, side * 1.78, 0.91, 0.05, 0.28)
      for (const offset of [-0.32, 0.32])
        b.box(0xe9dfcc, dx + offset, 3.98, side * 1.79, 0.043, 3.68, 0.06)
      for (const h of [2.08, 5.84, 6.08])
        b.box(trim, dx, h, side * 1.72, 0.98, 0.12, 0.36)
      b.box(bronze, dx, 2.14, side * 1.88, 0.86, 0.05, 0.05)
    }
  }
  render.box(pale, 0, 6.42, 0, 21.9, 0.73, 3.7)
  b.box(0xd1c8b3, 0, 6.02, 0, 21, 0.13, 3.94)
  b.box(trim, 0, 6.85, 0, 22, 0.15, 4.1)
  for (const bay of [-6.5, 0, 6.5]) {
    scroll(bay, 6.37, 1.856, 6.06, 0.49, 3)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const angle = new T.Quaternion().setFromAxisAngle(
          new T.Vector3(0, 0, 1),
          (-side * Math.PI) / 4,
        )
        b.box(
          0xe5d5b6,
          bay + side * (2.54 + j * 0.096),
          5.91 - j * 0.111,
          1.725,
          0.087,
          0.47,
          0.115,
          angle,
        )
      }
    }
  }
  // Individual spotlights tilt towards the gold characters. Place their
  // supports on the roof rather than leaving the letters suspended.
  for (let i = -2; i <= 2; i++) {
    const px = i * 4.1
    b.box(iron, px, 7.85, 0.72, 0.058, 2.23, 0.083)
    b.beam(
      iron,
      0.037,
      new T.Vector3(px, 8.17, 0.71),
      new T.Vector3(px, 6.87, -1.37),
    )
    b.box(iron, px, 7.11, 1.47, 0.063, 0.42, 0.054)
    const tilt = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(1, 0, 0),
      0.57,
    )
    b.box(0x4a4b4a, px, 7.29, 1.53, 0.38, 0.267, 0.244, tilt)
  }
  for (let i = -5; i <= 5; i++) {
    b.box(iron, i * 1.88, 7.4, -0.1, 0.061, 1.42, 0.06)
    b.beam(
      iron,
      0.031,
      new T.Vector3(i * 1.88, 8, -0.1),
      new T.Vector3(i * 1.88, 6.8, -1.3),
    )
  }
  for (const h of [7.12, 7.95]) b.box(iron, 0, h, -0.1, 19, 0.042, 0.05)
  letters(root, '昆明动物园', [0, 8.22, 0.96], 20.5, 2.32, '#f2b938')
  for (const bay of [-6.5, 0, 6.5]) {
    b.box(iron, bay, 4.98, -0.22, 5.92, 0.09, 0.13)
    b.box(iron, bay, 5.84, -0.22, 5.92, 0.09, 0.13)
    for (const h of [5.08, 5.73])
      b.box(0x988760, bay, h, -0.16, 5.95, 0.04, 0.05)
    for (let i = -14; i <= 14; i++)
      b.box(iron, bay + i * 0.199, 5.39, -0.22, 0.025, 0.94, 0.04)
    for (const side of [-1, 1]) {
      const px = bay + side * 2.74
      for (let i = 0; i < 9; i++)
        b.box(iron, px, 3.08, -1.28 + i * 0.248, 0.045, 3.75, 0.048)
      for (let j = 0; j < 5; j++)
        b.box(bronze, px, 1.4 + j * 0.86, -0.29, 0.054, 0.055, 2.1)
    }
  }
  for (const side of [-1, 1]) {
    const cx = side * 12.85
    render.box(pale, cx, 4.19, -0.8, 5.97, 5.98, 5.3)
    b.box(trim, cx, 7.09, -0.8, 6.24, 0.33, 5.62)
    b.box(pale, cx, 7.46, -0.8, 5.98, 0.58, 5.27)
    scroll(cx, 7.46, 1.865, 5.95, 0.55, 3)
    storefront(b, cx, side < 0)
    p.box(0xe4ddd0, cx + side * 2.37, 1.68, 1.89, 1.0, 0.92, 0.12)
    p.box(0xe4ddd0, cx - side * 2.37, 1.68, 1.89, 0.98, 0.92, 0.12)
    if (side < 0) {
      // Red square shop signs in the December 2024 image, without logos.
      for (const k of [-1, 0, 1])
        b.box(0xa72327, cx + k * 1.15, 5.63, 1.94, 1.05, 1.19, 0.155)
      letters(root, '华莱堡', [cx, 5.63, 2.04], 3.43, 0.95, '#fffbec')
      b.box(0x982b2b, cx, 4.89, 1.99, 3.43, 0.26, 0.12)
      letters(root, '汉堡炸鸡', [cx, 4.89, 2.07], 1.96, 0.245, '#fff0d1')
    } else {
      b.box(0x1e2828, cx, 5.07, 1.99, 3.93, 1.31, 0.19)
      letters(root, '咨询服务室', [cx, 4.91, 2.11], 3.38, 0.58, '#ecc165')
      for (const k of [-1, 0, 1])
        b.box(iron, cx + k * 1.1, 5.86, 2.19, 0.18, 0.14, 0.4)
    }
    b.box(0xa53623, side * 10.44, 4.36, 1.98, 0.94, 4.83, 0.15)
    for (const d of [-1, 1])
      b.box(0xe0bb75, side * 10.44 + d * 0.439, 4.36, 2.064, 0.019, 4.76, 0.014)
    letters(
      root,
      side < 0 ? '寻忆春城' : '年味圆通',
      [side * 10.44, 4.36, 2.08],
      0.81,
      3.96,
      '#ffdb83',
      0,
      true,
    )
    b.box(pale, side * 17.7, 3.1, -0.9, 4.6, 3.82, 4.9)
    b.box(0x445357, side * 17.7, 3.32, 1.59, 3.31, 2.32, 0.08)
    for (let j = -2; j <= 2; j++)
      b.box(iron, side * 17.7 + j * 0.814, 3.32, 1.655, 0.052, 2.39, 0.078)
    for (const y of [2.13, 3.85, 4.52])
      b.box(iron, side * 17.7, y, 1.655, 3.36, 0.068, 0.09)
    p.box(0xdbd5be, side * 17.83, 1.68, 1.575, 4.28, 0.9, 0.17)
    b.box(trim, side * 17.7, 5.15, -0.9, 4.87, 0.32, 5.2)
    b.box(pale, side * 15, 2.6, -12, 1, 4.2, 18)
  }
  // The sheltered turnstiles are a separate structure farther into the park.
  const [tx, tz] = MONUMENTS.gates.east_entry.center
  const shed = new T.Group()
  shed.position.set(tx, height(tx, tz), tz)
  shed.rotation.y = 0.113
  scene.add(shed)
  const s = parts(shed, material)
  s.box(0x334940, 0, 4.3, 0, 18.9, 0.45, 5.7)
  s.box(0x8c9790, 0, 4.55, 0, 19, 0.09, 5.8)
  for (let j = -8; j <= 8; j += 4) {
    for (const d of [-2, 2]) s.box(0x345249, j, 1.25, d, 0.22, 5.98, 0.23)
    if (j !== 0) s.box(0x577568, j, -0.11, 0.02, 0.43, 2.5, 1.2)
  }
  s.finish()
  b.finish()
  render.finish()
  p.finish()
}
