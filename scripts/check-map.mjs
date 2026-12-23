// Offline consistency checks, not a verification of current surveyed positions.
import assert from 'node:assert/strict'
import { CatmullRomCurve3, Vector3 } from 'three'
import { landmarks, local, anchor, secondary } from '../landmarks.js'
import { walkStops, circuit, stops, study, height } from '../park.js'
import { boundary } from '../wildlife.js'
import { MONKEY_STUDY } from '../monkey.js'

const distance = ([x, z], [u, v]) => Math.hypot(x - u, z - v)
const expected = [
  [369, 102.710779, 25.054347],
  [376, 102.711651, 25.053734],
  [380, 102.71128, 25.053341],
  [718, 102.706855, 25.054727],
  [751, 102.708348, 25.053483],
]
assert.equal(new Set(landmarks.map((p) => p.row)).size, landmarks.length)
assert.equal(landmarks.length, 45)
for (const [row, lon, lat] of expected)
  assert.deepEqual(anchor(row), local(lon, lat))
assert.ok(distance(secondary(102.7092129, 25.0564388), anchor(387)) < 1e-6)
const span = [0, 1].map((k) => {
  const data = landmarks.map((p) => p.xy[k])
  assert.ok(data.every(Number.isFinite))
  return Math.max(...data) - Math.min(...data)
})
assert.ok(Math.abs(span[0] - 847.11) < 0.1 && Math.abs(span[1] - 454.29) < 0.1)
console.log(
  'POI span east-west, north-south (m)',
  span.map((n) => n.toFixed(2)),
)
for (const [a, b] of [
  [714, 718],
  [718, 726],
  [718, 369],
  [380, 387],
  [751, 718],
  [376, 369],
  [377, 390],
  [750, 385],
]) {
  console.log(
    a,
    b,
    'straight-line metres',
    distance(anchor(a), anchor(b)).toFixed(2),
  )
}
assert.equal(new Set(stops.map((s) => s.id)).size, stops.length)
assert.ok(study.isolated && !walkStops.some((s) => s.id === study.id))
const route = new CatmullRomCurve3(
  circuit.map(([x, z]) => new Vector3(x, 0, z)),
  true,
)
route.arcLengthDivisions = 5000
const length = route.getLength(),
  arcs = route.getLengths()
const samples = route
  .getSpacedPoints(Math.ceil(length * 10))
  .map(({ x, z }) => [x, z])
assert.ok(samples.every(([x, z]) => Number.isFinite(height(x, z))))
const closest = (xy) => {
  let min = Infinity
  for (const point of samples) min = Math.min(min, distance(point, xy))
  return min
}
console.log('Projected loop length (m)', length.toFixed(2))
let previous = -1
for (const s of walkStops) {
  const index = circuit.findIndex(([x, z]) => x === s.x && z === s.z)
  assert.ok(index > previous, s.id + ' must follow the previous stop')
  previous = index
  if (s.reference) assert.deepEqual(s.look, anchor(s.row))
  const m =
    arcs[Math.round((index / circuit.length) * route.arcLengthDivisions)]
  const p = route.getPointAt(m / length)
  const error = distance([s.x, s.z], [p.x, p.z])
  assert.ok(error < 0.5, s.id + ' jump differs by over 0.5 m')
  console.log(
    s.id,
    'station, jump offset, nearest centreline (m)',
    m.toFixed(2),
    error.toFixed(2),
    closest(s.look).toFixed(2),
  )
}
// The displayed walk is 5.1 m wide. Exclude the flower viewpoint itself.
for (const l of landmarks)
  if (l.row !== 376) {
    const d = closest(l.xy)
    if (d < 4)
      console.warn('Check point near road', l.name, l.row, d.toFixed(2))
    assert.ok(d > 2.6, 'POI intersects inferred route: ' + l.name)
  }
for (const [id, r] of [
  ['rhino', 4.05],
  ['elephant', 8],
]) {
  const s = walkStops.find((p) => p.id === id)
  const [x, z] = s.look
  const radius = boundary(s, r)
  // Model connects consecutive fence posts by straight rails. Check the whole
  // segment, not just the distance from the centre to the closest visitor.
  const count = id === 'rhino' ? 18 : 28
  const rim = Array.from({ length: count }, (_, i) => {
    const a = (i * 2 * Math.PI) / count
    assert.ok(radius(a) > 0)
    return [x + radius(a) * Math.sin(a), z + radius(a) * Math.cos(a)]
  })
  let min = Infinity
  for (const [u, v] of samples) {
    if (Math.hypot(x - u, z - v) > 2 * r + 5) continue
    for (let i = 0; i < count; i++) {
      const [ax, az] = rim[i],
        [bx, bz] = rim[(i + 1) % count]
      const dx = bx - ax,
        dz = bz - az
      const t = Math.min(
        1,
        Math.max(0, ((u - ax) * dx + (v - az) * dz) / (dx * dx + dz * dz)),
      )
      min = Math.min(min, Math.hypot(u - ax - t * dx, v - az - t * dz))
    }
  }
  // Allow for 0.05 m of sampling uncertainty, 0.12 m posts and 0.09 m curb.
  assert.ok(min > 2.55 + 0.05 + 0.12 + 0.09, id + ' fence intrudes on walk')
  console.log(id, 'minimum centreline to fence axis (m)', min.toFixed(2))
}
const eye = distance([study.x, study.z], study.look)
assert.ok(
  eye > MONKEY_STUDY.islandRadius + MONKEY_STUDY.ditchWidth &&
    eye < MONKEY_STUDY.outerRadius,
)
assert.ok(closest(study.look) > MONKEY_STUDY.outerRadius + 3)
console.log('PASS — local scene geometry only')
