import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Metric UVs preserve the grain on long narrow treads. The albedo, normal
// and ARM maps use the same Poly Haven scans as the paths (see CREDITS.md).
export function plazaPavers(root) {
  const loader = new T.TextureLoader().setPath(
    import.meta.env.BASE_URL + 'surfaces/',
  )
  function load(suffix) {
    const t = loader.load('large_grey_tiles_' + suffix + '.jpg')
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 8
    if (suffix === 'diff') t.colorSpace = T.SRGBColorSpace
    return t
  }
  const arm = load('arm')
  const mat = new T.MeshStandardMaterial({
    map: load('diff'),
    normalMap: load('nor_gl'),
    normalScale: new T.Vector2(0.55, 0.55),
    roughnessMap: arm,
    aoMap: arm,
    roughness: 0.88,
    vertexColors: true,
  })
  const solids = []
  function block(x, top, z, w, h, d, shade, scaleU, scaleV = scaleU) {
    const g = new T.BoxGeometry(w, h, d)
    g.translate(x, top - h / 2, z)
    const { position: p, normal: n, uv } = g.attributes
    const rgb = []
    for (let i = 0; i < p.count; i++) {
      const horizontal = n.getY(i) > 0.5
      const u = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i)
      const v = horizontal ? -p.getZ(i) : p.getY(i)
      uv.setXY(i, u / scaleU, v / scaleV)
      const tint =
        shade * (horizontal ? 1 : p.getY(i) < top - 0.01 ? 0.48 : 0.87)
      rgb.push(tint * 1.03, tint, tint * 0.97)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    solids.push(g)
  }
  block(0, 0.21, 16.8, 43, 0.56, 20, 1.34, 2.28, 1.43)
  // Inlaid bands across and along the square, visible in both photo sets.
  for (let i = -4; i <= 4; i++)
    block(i * 4.85, 0.222, 17.16, 0.19, 0.015, 19.18, 0.29, 1.18)
  for (const z of [8.23, 13.08, 17.93, 22.78])
    block(0, 0.225, z, 43, 0.018, 0.19, 0.29, 1.18)
  for (let i = 0; i < 8; i++) {
    const front = 7.58 - i * 0.42,
      y = 0.21 + (i + 1) * 0.13
    block(0, y, front - 0.21, 39, y, 0.42, 0.96, 3.56, 2.36)
    block(0, y + 0.006, front + 0.009, 39, 0.035, 0.035, 1.4, 3.56, 2.36)
    block(0, y - 0.029, front + 0.003, 39, 0.022, 0.013, 0.26, 3.56, 2.36)
  }
  block(0, 1.25, -1.77, 39, 0.85, 4.22 * 2 + 3.54, 1.07, 2.65, 2.09)
  const merged = mergeGeometries(solids)
  const m = new T.Mesh(merged, mat)
  m.castShadow = m.receiveShadow = true
  root.add(m)
  solids.forEach((g) => g.dispose())
}

// Raised paired scrolls on the parapets and the lintel, drawn into an
// albedo and a bump texture. The line of repeat follows each masonry bay.
export function plasterBand(root) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const c = canvas.getContext('2d')
  c.fillStyle = '#e9e2d4'
  c.fillRect(0, 0, 512, 128)
  const relief = new Path2D()
  for (let i = 0; i < 4; i++) {
    const sign = i % 2 === 0 ? 1 : -1
    for (let j = 0; j <= 110; j++) {
      const t = j / 110,
        angle = t * 2.58 * Math.PI
      const r = 4 + 48 * t
      const x = 64 + 128 * i + sign * r * Math.cos(angle),
        y = 66 + r * Math.sin(angle)
      if (j === 0) relief.moveTo(x, y)
      else relief.lineTo(x, y)
    }
    relief.quadraticCurveTo(
      64 + 128 * i - sign * 45,
      123,
      64 + 128 * i - sign * 64,
      60,
    )
  }
  relief.moveTo(0, 7)
  relief.lineTo(512, 7)
  relief.moveTo(0, 121)
  relief.lineTo(512, 121)
  c.lineJoin = c.lineCap = 'round'
  for (const [dy, w, col] of [
    [5, 19, '#827564'],
    [1, 15, '#c6b8a4'],
    [-2, 11, '#fffcef'],
  ]) {
    c.setTransform(1, 0, 0, 1, 0, dy)
    c.strokeStyle = col
    c.lineWidth = w
    c.stroke(relief)
  }
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = T.RepeatWrapping
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const mat = new T.MeshStandardMaterial({
    map: tex,
    bumpMap: tex,
    bumpScale: 0.016,
    roughness: 0.83,
  })
  return (x, y, z, w, h, repeats) => {
    const face = new T.PlaneGeometry(w, h)
    for (let j = 0; j < 4; j++)
      face.attributes.uv.setX(j, face.attributes.uv.getX(j) * repeats)
    const rel = new T.Mesh(face, mat)
    rel.position.set(x, y, z)
    rel.receiveShadow = true
    root.add(rel)
  }
}

// Ribbed shades use one instanced mesh per size. Dark seams, gold hems and
// reflected red light near the centre are baked into vertex colours.
export function lanterns(root, parts) {
  function shell(ribs, rows) {
    const geo = new T.SphereGeometry(1, ribs * 4, rows)
    const p = geo.attributes.position,
      uv = geo.attributes.uv
    const colors = []
    for (let i = 0; i < p.count; i++) {
      const phase = uv.getX(i) * ribs * Math.PI * 2
      const y = p.getY(i),
        seam = (0.5 + 0.5 * Math.cos(phase)) ** 5
      const r = (1 - 0.045 * seam) * (1 + 0.09 * y * y)
      p.setXYZ(i, p.getX(i) * r, y * 0.78, p.getZ(i) * r)
      const c = new T.Color(Math.abs(y) > 0.909 ? 0xe9ae42 : 0xd4201c)
      const tone = (1 - seam * 0.38) * (0.58 + 0.42 * (1 - y * y))
      colors.push(c.r * tone, c.g * tone, c.b * tone)
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    return geo
  }
  const mat = new T.MeshStandardMaterial({
    roughness: 0.73,
    emissive: 0x460500,
    emissiveIntensity: 0.4,
    vertexColors: true,
  })
  const large = new T.InstancedMesh(shell(16, 18), mat, 6)
  const row = new T.InstancedMesh(shell(6, 10), mat, 30)
  large.count = row.count = 0
  const scratch = new T.Matrix4()
  const cap = new T.CylinderGeometry(1, 1, 1, 16)
  function hang(x, y, z, r, small) {
    const shades = small ? row : large
    shades.setMatrixAt(
      shades.count++,
      scratch.makeScale(r, r, r).setPosition(x, y, z),
    )
    for (const s of [-1, 1])
      parts.piece(
        cap,
        0xcd8b24,
        x,
        y + s * r * 0.74,
        z,
        r * 0.34,
        r * 0.14,
        r * 0.34,
      )
    parts.box(
      0x443725,
      x,
      (5.99 + y + r * 0.78) / 2,
      z,
      0.02,
      5.99 - y - r * 0.78,
      0.02,
    )
    for (let k = small ? 0 : -3; k <= (small ? 0 : 3); k++) {
      const dx = r * 0.045 * k
      parts.box(
        k % 2 ? 0xbc6119 : 0xdb9523,
        x + dx,
        y - r * 1.1,
        z,
        0.036 * r,
        r * (0.63 - 0.023 * Math.abs(k)),
        0.046 * r,
      )
    }
  }
  for (const x of [-6.5, 0, 6.5]) {
    for (const side of [-1, 1]) hang(x + side * 1.29, 5.18, 0.92, 0.66, false)
    for (let i = 0; i < 10; i++)
      hang(x + (i - 4.5) * 0.563, 5.73, 1.84, 0.242, true)
  }
  large.castShadow = large.receiveShadow = row.receiveShadow = true
  root.add(large, row)
}

// Small-scale flaking and rain staining near the drip-edge on pale render.
// One texture is shared across the two wings and the four recessed piers.
export function stucco(root, parts) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')
  let seed = 843
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const gradient = c.createLinearGradient(0, 0, 0, 512)
  for (const [at, col] of [
    [0, '#9f9484'],
    [0.07, '#e6dfd2'],
    [0.31, '#fffdf5'],
    [0.8, '#f5f0e5'],
    [0.96, '#d2cbbf'],
    [1, '#938c80'],
  ])
    gradient.addColorStop(at, col)
  c.fillStyle = gradient
  c.fillRect(0, 0, 512, 512)
  const px = c.getImageData(0, 0, 512, 512)
  for (let i = 0; i < px.data.length; i += 4) {
    const value = (r() - 0.5) * 19
    for (let j = 0; j < 3; j++) px.data[i + j] += value
  }
  c.putImageData(px, 0, 0)
  for (let i = 0; i < 470; i++) {
    c.fillStyle = r() > 0.83 ? '#49412d12' : '#a68c6710'
    c.fillRect(512 * r(), 0, 0.7 + r() * 3.2, r() ** 4 * 168)
    c.fillRect(512 * r(), 512, 1 + r() * 4, -(r() ** 3) * 62)
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  return parts(
    root,
    new T.MeshStandardMaterial({
      map: tex,
      roughness: 0.87,
      bumpMap: tex,
      bumpScale: 0.013,
    }),
  )
}

// The two storefronts have dark recessed panes, projecting canopies,
// metal muntins, a lit inner window and stone sills.
export function storefront(b, x, left) {
  const w = left ? 3.41 : 3.7
  b.box(0x1a1d1d, x, 2.72, 1.9, w, 3.16, 0.1)
  b.box(0x303234, x, 4.37, 2.11, w + 0.19, 0.13, 0.73)
  for (const s of [-1, 1]) {
    b.box(0x514e47, x + s * w * 0.48, 2.76, 1.976, 0.13, 3.05, 0.14)
    b.box(0x293638, x + s * w * 0.24, 2.71, 1.978, w * 0.447, 2.97, 0.025)
    b.box(0x475455, x + s * w * 0.24, 3.55, 1.996, w * 0.447, 1.1, 0.017)
    b.box(0x514d48, x + s * 0.033, 2.78, 2.014, 0.058, 2.94, 0.053)
    b.box(0xa79b81, x + s * 0.12, 2.42, 2.06, 0.033, 0.49, 0.06)
    b.box(0x4d4c45, x + s * w * 0.236, 3.92, 2.018, w * 0.46, 0.057, 0.048)
  }
  b.box(0x776f64, x, 1.28, 2.07, w + 0.11, 0.084, 0.59)
  // Narrow freestanding display stands sit to the sides of the entrances.
  const sx = x + (left ? -1 : 1) * (w * 0.5 - 0.26)
  b.box(0x625e55, sx, 1.31, 2.68, 0.81, 0.13, 0.5)
  b.box(0x4e4842, sx, 1.95, 2.68, 0.73, 1.28, 0.081)
  b.box(left ? 0xac3423 : 0x255a4b, sx, 1.96, 2.732, 0.69, 1.22, 0.03)
  for (let i = 0; i < 5; i++)
    b.box(
      0xf5d78b,
      sx,
      2.37 - i * 0.095,
      2.752,
      i ? 0.39 : 0.58,
      i ? 0.023 : 0.062,
      0.016,
    )
  b.box(0xe9d5ae, sx, 1.71, 2.752, 0.56, 0.38, 0.02)
}
