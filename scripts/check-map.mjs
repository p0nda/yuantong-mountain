// Automated spatial & geometric checks for the 1:1 OSM + DEM Kunming Zoo model.
import assert from 'node:assert/strict'
import {
  CatmullRomCurve3,
  Vector3,
  MeshBasicMaterial,
  Group,
  Raycaster,
} from 'three'
import { buildGround, pavedPath } from '../terrain.js'
import { landmarks, anchor } from '../landmarks.js'
import {
  walkStops,
  circuit,
  stops,
  height,
  rawDemHeight,
  BASE_ELEVATION,
  pip,
  polyEdgeDist,
} from '../park.js'
import {
  ZOO_BOUNDARY,
  PATHS,
  MONKEY_HILL,
  ENCLOSURES,
  WATER,
  MONUMENTS,
} from '../park-data.js'

const distance = ([x, z], [u, v]) => Math.hypot(x - u, z - v)

// 1. All 45 calibrated 2022 historical POIs must fall strictly inside OSM ZOO_BOUNDARY.
assert.equal(new Set(landmarks.map((p) => p.row)).size, landmarks.length)
assert.equal(landmarks.length, 45)
for (const p of landmarks) {
  assert.ok(p.xy.every(Number.isFinite), 'Non-finite POI: ' + p.name)
  assert.ok(
    pip(p.xy[0], p.xy[1], ZOO_BOUNDARY),
    `POI outside OSM zoo boundary: ${p.name} (${p.row})`,
  )
}
console.log('POIs inside OSM way/35842505: 45/45')

// Burmese campaign memorial GCJ-02->WGS-84 alignment check vs OSM node/10722735483
const burmeseResidual = distance(anchor(387), MONUMENTS.burmese.pos)
console.log('Burmese memorial residual vs OSM (m):', burmeseResidual.toFixed(2))
assert.ok(
  burmeseResidual < 3.0,
  'Burmese memorial residual >= 3m: ' + burmeseResidual,
)

// 2. Pairwise calibrated distances (logged for test.mjs verification)
const pairs = [
  [714, 718],
  [718, 726],
  [718, 369],
  [380, 387],
  [751, 718],
  [376, 369],
  [377, 390],
  [750, 385],
]
for (const [a, b] of pairs) {
  console.log(
    a,
    b,
    'straight-line m:',
    distance(anchor(a), anchor(b)).toFixed(2),
  )
}

// 3. Real Monkey Hill OSM double-contour checks (integrated in walkStops!)
const m = MONKEY_HILL.metrics
console.log('Monkey Hill OSM metrics:', m)
assert.ok(
  m.wallLen >= 43 && m.wallLen <= 47,
  'Unexpected Monkey wallLen: ' + m.wallLen,
)
assert.ok(
  m.rockLen >= 36 && m.rockLen <= 39,
  'Unexpected Monkey rockLen: ' + m.rockLen,
)
assert.ok(
  m.moatMin >= 3.0 && m.moatMax <= 4.0,
  'Unexpected moat width: ' + m.moatMin + '-' + m.moatMax,
)
assert.ok(
  walkStops.some((s) => s.id === 'monkey' && s.isMonkey),
  'Monkey stop missing from walkStops',
)

// Compare the compiled geometry itself with the figures shown to visitors.
// Source vertices are rounded to 0.1 m in the distributable map.
const { wall, rock } = MONKEY_HILL
function polygonArea(points) {
  return (
    Math.abs(
      points.reduce((sum, [x, z], i) => {
        const [a, b] = points[(i + 1) % points.length]
        return sum + x * b - a * z
      }, 0),
    ) / 2
  )
}
for (const [poly, area, len] of [
  [wall, m.wallArea, m.wallLen],
  [rock, m.rockArea, m.rockLen],
]) {
  assert.ok(
    Math.abs(polygonArea(poly) - area) < 2,
    'Monkey Hill polygon disagrees with mapped area',
  )
  const u = poly.map(
    ([x, z]) => x * Math.cos(m.axisRad) + z * Math.sin(m.axisRad),
  )
  assert.ok(
    Math.abs(Math.max(...u) - Math.min(...u) - len) < 0.18,
    'Monkey Hill long axis mismatch',
  )
}
const widths = rock
  .map(([x, z]) => {
    assert.ok(pip(x, z, wall), 'Rock vertex outside retaining wall')
    return polyEdgeDist(x, z, wall)
  })
  .sort((a, b) => a - b)
const midpoint =
  (widths[Math.floor((widths.length - 1) / 2)] +
    widths[Math.floor(widths.length / 2)]) /
  2
assert.ok(Math.abs(midpoint - m.moatMedian) < 0.08, 'Moat median mismatch')
assert.ok(
  Math.abs(widths[0] - m.moatMin) < 0.15 &&
    Math.abs(widths.at(-1) - m.moatMax) < 0.15,
  'Moat range mismatch',
)

// 4. Real DEM elevation sanity check inside park boundary
let minEle = Infinity,
  maxEle = -Infinity
for (let x = -500; x <= 500; x += 15)
  for (let z = -340; z <= 340; z += 15)
    if (pip(x, z, ZOO_BOUNDARY)) {
      const e = rawDemHeight(x, z) + BASE_ELEVATION
      assert.ok(Number.isFinite(e))
      if (e < minEle) minEle = e
      if (e > maxEle) maxEle = e
    }
const relief = maxEle - minEle
console.log(
  `DEM inside zoo: ${minEle.toFixed(1)}–${maxEle.toFixed(1)} m ASL (relief ${relief.toFixed(1)} m)`,
)
assert.ok(relief > 28 && relief < 50, 'Unexpected DEM relief: ' + relief)

// 5. All 14 stops lie on the closed OSM tour curve with zero enclosure intrusions.
assert.equal(new Set(stops.map((s) => s.id)).size, stops.length)
assert.equal(stops.length, 14)
const east = stops.find((s) => s.id === 'east')
const { east_outer, east_entry } = MONUMENTS.gates
assert.deepEqual(east.look, east_outer.pos)
assert.ok(distance([east.x, east.z], east_outer.pos) < 21)
assert.ok(distance(east.look, east_entry.center) > 90)
// A valid route point can still face the wrong landmark or the rear wall.
const hill = stops.find((s) => s.id === 'hill')
const westArch = MONUMENTS.paifangs.find((p) => p.label === '西牌坊')
assert.deepEqual(hill.look, westArch.pos)
const tomb = stops.find((s) => s.id === 'tomb')
const [tx, tz] = MONUMENTS.tomb.center
const [fx, fz] = tomb.focusPoint
assert.ok(pip(fx, fz, MONUMENTS.tomb.pts))
const front = (fx - tx) * (tomb.x - tx) + (fz - tz) * (tomb.z - tz)
const scale =
  distance([fx, fz], [tx, tz]) * distance([tomb.x, tomb.z], [tx, tz])
assert.ok(front / scale > 0.85, 'Tomb camera should face the colonnade')
for (const [id, area] of [
  ['giraffe', ENCLOSURES.giraffe],
  ['lion', ENCLOSURES.carnivore[2]],
  ['tiger', ENCLOSURES.carnivore[1]],
  ['elephant', ENCLOSURES.elephant_main],
  ['rhino', ENCLOSURES.rhino],
]) {
  const s = stops.find((s) => s.id === id)
  assert.ok(pip(...s.look, area.pts), id + ' focal point outside enclosure')
}
const route = new CatmullRomCurve3(
  circuit.map(([x, z]) => new Vector3(x, 0, z)),
  true,
  'centripetal',
  0.35,
)
route.arcLengthDivisions = 6000
const length = route.getLength(),
  arcs = route.getLengths()
console.log('Projected OSM loop length (m):', length.toFixed(2))

for (const s of walkStops) {
  const idx =
    s.routeIndex ?? circuit.findIndex(([x, z]) => x === s.x && z === s.z)
  const distM = arcs[Math.round((idx / circuit.length) * (arcs.length - 1))]
  const p = route.getPointAt(distM / length)
  const err = distance([s.x, s.z], [p.x, p.z])
  assert.ok(err < 0.5, s.id + ' jump offset >= 0.5 m: ' + err)
  assert.ok(Number.isFinite(height(s.x, s.z)))
  console.log(
    s.id.padEnd(10),
    'arc(m)=',
    distM.toFixed(1).padStart(6),
    'err=',
    err.toFixed(2),
  )
}

const forbidden = [
  ['monkey.wall', MONKEY_HILL.wall],
  ['elephant_main', ENCLOSURES.elephant_main.pts],
  ['elephant_west', ENCLOSURES.elephant_west.pts],
  ['rhino', ENCLOSURES.rhino.pts],
  ['giraffe', ENCLOSURES.giraffe.pts],
  ...ENCLOSURES.carnivore.map((enc, i) => ['carnivore' + i, enc.pts]),
  ['pond', WATER.pond.pts],
  ['tomb', MONUMENTS.tomb.pts],
]
const samples = route.getSpacedPoints(Math.ceil(length))
for (const p of samples) {
  for (const [name, poly] of forbidden) {
    assert.ok(
      !pip(p.x, p.z, poly),
      `Route enters ${name} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`,
    )
  }
}

// Check the rendered mesh. A DEM sample alone cannot catch a triangle
// bridging the moat or poking up through an inclined slab between samples.
const land = buildGround(new Group(), new MeshBasicMaterial())
const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
const hits = []
function groundAt(x, z) {
  down.ray.origin.set(x, 100, z)
  hits.length = 0
  down.intersectObjects(land.children, false, hits)
  return hits[0]?.point.y
}
assert.equal(
  groundAt(...MONKEY_HILL.center),
  undefined,
  'Terrain covers the rock island',
)
for (const tile of land.children) {
  const geo = tile.geometry
  const p = new Vector3()
  for (const i of geo.index.array) {
    p.fromBufferAttribute(geo.attributes.position, i)
    assert.ok(
      geo.boundingBox.containsPoint(p),
      'A terrain vertex is outside its culling bounds',
    )
  }
}
const corner = new Vector3(),
  center = new Vector3()
let tested = 0
for (const path of PATHS) {
  const road = pavedPath(path)
  if (!road) continue
  for (let i = 0; i < road.userData.pavingIndices; i += 3) {
    center.set(0, 0, 0)
    for (let j = 0; j < 3; j++) {
      center.add(
        corner.fromBufferAttribute(
          road.attributes.position,
          road.index.getX(i + j),
        ),
      )
    }
    center.multiplyScalar(1 / 3)
    const { x, y, z } = center
    const ground = groundAt(x, z)
    if (ground === undefined) {
      assert.ok(
        polyEdgeDist(x, z, MONKEY_HILL.wall) < 1.2 ||
          pip(x, z, MONKEY_HILL.wall),
        'Gap under road ' + path.id,
      )
      continue
    }
    assert.ok(ground < y, `Terrain above road ${path.id} at ${x},${z}`)
    tested++
  }
  road.dispose()
}
console.log(
  'Terrain tiles:',
  land.children.length,
  'paving triangles checked:',
  tested,
)

console.log('PASS — OSM + DEM model geometry verified')
