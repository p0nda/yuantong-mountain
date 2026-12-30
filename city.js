import * as T from 'three'
import { blocks } from './city-data.js'
import { rawDemHeight } from './park.js'

// City massing beyond the park. No borrowed facade photography.
function windows() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#dcd8d2'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const x = i * 64,
        y = j * 64
      ctx.fillStyle = '#b4b6b5'
      ctx.fillRect(x, y + 56, 64, 4)
      ctx.fillStyle = '#73848d'
      ctx.fillRect(x + 7, y + 9, 50, 40)
      ctx.fillStyle = ['#526573', '#72828b', '#899aa2', '#49575e'][
        (i * 13 + j * 5 + ((i * j) % 7)) % 4
      ]
      ctx.fillRect(x + 9, y + 12, 46, 34)
      ctx.fillStyle = '#c9c8ba'
      ctx.fillRect(x + 30, y + 12, 2.5, 35)
      ctx.fillRect(x + 8, y + 19, 48, 1.6)
      if ((i + j * 3) % 5 === 0) ctx.fillRect(x + 43, y + 42, 18, 11)
    }
  const m = new T.CanvasTexture(canvas)
  m.colorSpace = T.SRGBColorSpace
  m.wrapS = m.wrapT = T.RepeatWrapping
  return m
}
export function buildCity(scene) {
  const walls = new T.MeshLambertMaterial({
    map: windows(),
    side: T.DoubleSide,
  })
  const roof = new T.MeshLambertMaterial({
    color: 0xb1aca1,
    side: T.DoubleSide,
  })
  const tiles = new Map()
  for (const [id, metres, levels, outline] of blocks) {
    const [x, z] = outline[0],
      key = Math.floor(x / 150) + ',' + Math.floor(z / 150)
    if (!tiles.has(key)) tiles.set(key, { v: [], uv: [], color: [], lids: [] })
    const { v, uv, color, lids } = tiles.get(key)
    const ys = outline.map((p) => rawDemHeight(...p))
    const floors = levels ?? (metres ? metres / 3.2 : 4)
    const bottom = Math.min(...ys) - 6,
      top = ys.reduce((a, b) => a + b) / ys.length + (metres ?? floors * 3.2)
    const tint = new T.Color(
      [0xc2cfd5, 0xd7e0ec, 0xf0e5d7, 0xb3bdbf, 0xffefd7][id % 5],
    )
    outline.forEach(([a, b], i) => {
      const [c, d] = outline[(i + 1) % outline.length]
      const w = Math.round(Math.hypot(a - c, b - d) / 3) / 8,
        h = (top - bottom) / 25.6
      v.push(
        a,
        bottom,
        b,
        c,
        bottom,
        d,
        a,
        top,
        b,
        a,
        top,
        b,
        c,
        bottom,
        d,
        c,
        top,
        d,
      )
      uv.push(0, -h, w, -h, 0, 0, 0, 0, w, -h, w, 0)
      for (let j = 0; j < 6; j++) color.push(tint.r, tint.g, tint.b)
    })
    const tris = T.ShapeUtils.triangulateShape(
      outline.map((p) => new T.Vector2(...p)),
      [],
    )
    for (const tri of tris)
      for (const idx of tri) lids.push(outline[idx][0], top, outline[idx][1])
  }
  walls.vertexColors = true
  for (const { v, uv, color, lids } of tiles.values()) {
    for (const [mat, xyz] of [
      [walls, v],
      [roof, lids],
    ]) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
      if (mat === walls) {
        g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      }
      g.computeVertexNormals()
      scene.add(new T.Mesh(g, mat))
    }
  }
}
