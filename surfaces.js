import * as T from 'three'

const loader = new T.TextureLoader().setPath(
  import.meta.env.BASE_URL + 'surfaces/',
)

function scan(name, u, v, onLoad) {
  const t = loader.load(name + '.jpg', onLoad)
  if (name.endsWith('_diff')) t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(u, v)
  t.anisotropy = 4
  return t
}

export function groundMaterial() {
  // UVs span the entire hillside. Match world-scale texels in both directions.
  const turf = (layer) => scan('grass_ground_' + layer, 1160 / 7, 800 / 7)
  return new T.MeshStandardMaterial({
    map: turf('diff'),
    color: new T.Color(0.89, 1.34, 0.96),
    vertexColors: true,
    normalMap: turf('nor_gl'),
    normalScale: new T.Vector2(0.52, 0.52),
    roughness: 0.94,
  })
}

// Composite two repeats of the unlit stone into a single full-width albedo.
// Petals collect in windrows beside each curb, leaving a worn centre line.
// The live lighting and shadows still cover the entire surface.
function scatterPetals(texture) {
  const size = 2048
  const tile = document.createElement('canvas')
  tile.width = tile.height = size
  const ctx = tile.getContext('2d')
  for (let y = 0; y < size; y += 1024)
    for (let x = 0; x < size; x += 1024) ctx.drawImage(texture.image, x, y)

  let seed = 5728
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const petal = new Path2D('M0 5 C-6 -1 -3 -7 0 -4 C3 -7 6 -1 0 5')
  const shades = ['#f9d4cf', '#ffebe3', '#fdb0b6', '#e59299', '#f9c0bd']
  for (let group = 0; group < 760; group++) {
    const center = rand() * size
    const edge = rand() < 0.5 ? 1 : -1
    const offset = 28 + 970 * rand() ** 3
    const spread = rand() * 55 + 15
    const count = group % 3 === 0 ? 16 : 2
    for (let i = 0; i < count; i++) {
      const x = 1024 + edge * (1024 - offset + (rand() - 0.5) * spread)
      const y = center + (rand() - 0.5) * spread * 2
      if (x < 18 || x > size - 18) continue
      const s = 0.48 + 0.58 * rand()
      ctx.setTransform(1, 0, 0, 1, x, (size + y) % size)
      ctx.rotate(rand() * Math.PI * 2)
      ctx.scale(s, s)
      ctx.fillStyle = '#33161366'
      ctx.fill(petal)
      ctx.translate(0, -1.2)
      ctx.fillStyle = shades[Math.floor(rand() * shades.length)]
      ctx.fill(petal)
    }
  }
  texture.image = tile
  texture.needsUpdate = true
}

export function pathMaterial() {
  // One unit along V covers four metres, across U it covers 5.1 metres.
  const v = 4 / 5.1
  const arm = scan('large_grey_tiles_arm', 2, 2 * v)
  return new T.MeshStandardMaterial({
    map: scan('large_grey_tiles_diff', 1, v, scatterPetals),
    normalMap: scan('large_grey_tiles_nor_gl', 2, 2 * v),
    normalScale: new T.Vector2(0.83, 0.83),
    aoMap: arm,
    aoMapIntensity: 0.82,
    roughnessMap: arm,
    roughness: 1,
    side: T.DoubleSide,
  })
}

// Physical scan widths in metres. UVs here are in metres as well.
export function habitatSurface(name, scale, color, strength = 0.68) {
  const layer = (key) => scan(name + '_' + key, 1 / scale, 1 / scale)
  const arm = layer('arm')
  return new T.MeshStandardMaterial({
    color,
    map: layer('diff'),
    normalMap: layer('nor_gl'),
    normalScale: new T.Vector2(strength, strength),
    roughnessMap: arm,
    roughness: 1,
    aoMap: arm,
    aoMapIntensity: 0.76,
  })
}
export function footwaySurface() {
  const m = habitatSurface('concrete_pavement_02', 1.8, 0xf3f6ff, 0.65)
  m.side = T.DoubleSide
  m.polygonOffset = true
  m.polygonOffsetFactor = -1
  return m
}
