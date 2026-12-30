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
  ctx.fillStyle = gradient
  ctx.lineWidth = 5
  ctx.strokeStyle = '#663817'
  Array.from(text).forEach((s, j) => {
    const a = (j + 0.5) / text.length
    const x = c.width * (vertical ? 0.5 : a),
      y = c.height * (vertical ? a : 0.52)
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(text === '昆明动物园' ? 0.49 : 1, 1)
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
  b.box(0xc0b39c, 0, -0.07, 16.8, 43, 0.56, 20)
  for (let j = 0; j < 27; j++)
    b.box(0x8a7c69, 0, 0.214, 7.7 + j * 0.64, 42, 0.006, 0.016)
  for (let i = -9; i <= 9; i++)
    b.box(0x545452, i * 2.23, 0.216, 16.55, 0.085, 0.026, 18)
  for (let i = 0; i < 8; i++) {
    const d = 7.6 - i * 0.42
    p.box(
      0xdbd2bd,
      0,
      (i + 1) * 0.076 + 0.055,
      d - 0.225,
      39,
      (i + 1) * 0.152 + 0.122,
      0.47,
    )
    b.box(0x8a8174, 0, (i + 1) * 0.152 + 0.07, d, 39, 0.05, 0.043)
  }
  b.box(0xd1c3ad, 0, 0.85, -1.75, 39, 0.73, 12)
  for (const dx of [-9.75, -3.25, 3.25, 9.75]) {
    b.box(pale, dx, 3.78, 0, 0.75, 5.16, 3.4)
    for (const side of [-1, 1]) {
      b.box(0xded4bc, dx, 3.91, side * 1.73, 0.55, 3.98, 0.115)
      p.box(0xbdad93, dx, 1.68, side * 1.72, 0.88, 0.94, 0.29)
      for (const h of [2.08, 5.84, 6.08])
        b.box(trim, dx, h, side * 1.72, 0.98, 0.12, 0.36)
      b.box(bronze, dx, 2.14, side * 1.88, 0.86, 0.05, 0.05)
    }
  }
  b.box(pale, 0, 6.42, 0, 21.9, 0.73, 3.7)
  b.box(0xd1c8b3, 0, 6.02, 0, 21, 0.13, 3.94)
  b.box(trim, 0, 6.85, 0, 22, 0.15, 4.1)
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
    for (let i = -14; i <= 14; i++)
      b.box(iron, bay + i * 0.199, 5.39, -0.22, 0.025, 0.94, 0.04)
    for (const side of [-1, 1]) {
      const px = bay + side * 2.74
      for (let i = 0; i < 9; i++)
        b.box(iron, px, 3.08, -1.28 + i * 0.248, 0.045, 3.75, 0.048)
      for (let j = 0; j < 5; j++)
        b.box(bronze, px, 1.4 + j * 0.86, -0.29, 0.054, 0.055, 2.1)
      const lx = bay + side * 1.32
      b.sphere(0xc32619, lx, 5.27, 1.31, 0.62, 0.51, 0.62)
      for (const h of [4.8, 5.74])
        b.box(0xe0aa3f, lx, h, 1.31, 0.38, 0.094, 0.38)
      b.box(bronze, lx, 5.9, 1.31, 0.034, 0.33, 0.033)
      for (let j = -2; j <= 2; j++)
        b.box(0xd68e28, lx + 0.047 * j, 4.6, 1.31, 0.03, 0.39, 0.03)
    }
  }
  for (const side of [-1, 1]) {
    const cx = side * 12.85
    b.box(pale, cx, 4.19, -0.8, 5.97, 5.98, 5.3)
    b.box(trim, cx, 7.09, -0.8, 6.24, 0.33, 5.62)
    b.box(pale, cx, 7.46, -0.8, 5.98, 0.58, 5.27)
    b.box(0x304037, cx, 3.46, 1.89, 3.7, 4.48, 0.15)
    for (let j = -2; j <= 2; j++)
      b.box(bronze, cx + j * 0.75, 2.98, 1.99, 0.063, 3.46, 0.04)
    b.box(0x181e20, cx, 4.78, 1.99, 3.76, 0.099, 0.043)
    b.box(0x195144, cx, 5.27, 2.01, 3.89, 1, 0.08)
    letters(
      root,
      side < 0 ? '售票处' : '咨询服务',
      [cx, 5.3, 2.07],
      3.31,
      0.78,
      '#ffda7b',
    )
    for (let i = 0; i < 18; i++)
      b.box(0xddd3c2, cx - 2.69 + i * 0.312, 7.49, 1.857, 0.165, 0.36, 0.09)
    b.box(0xa53623, side * 10.44, 4.36, 1.98, 0.94, 4.83, 0.15)
    letters(
      root,
      side < 0 ? '圆通花潮' : '春满昆明',
      [side * 10.44, 4.36, 2.08],
      0.81,
      4.56,
      '#ffdb83',
      0,
      true,
    )
    b.box(pale, side * 17.7, 3.1, -0.9, 4.6, 3.82, 4.9)
    b.box(0x3b4641, side * 17.7, 3.32, 1.59, 3.31, 2.32, 0.08)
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
  p.finish()
}
