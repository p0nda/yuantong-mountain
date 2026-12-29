// Fetch WGS84 features separately. The scene's POI source may use shifted coordinates.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const query = `[out:json][timeout:60];
nwr["tourism"="zoo"](25.045,102.695,25.064,102.721)->.z;
(.z;way(around.z:500)["highway"];nwr(around.z:500)["zoo"];
nwr(around.z:500)["attraction"];nwr(around.z:500)["entrance"];
nwr(around.z:500)["historic"];way(around.z:500)["building"];);
out geom;`

function convert({ elements }) {
  const features = []
  for (const e of elements) {
    const props = { ...e.tags, osm_id: e.type + '/' + e.id }
    function line(nodes, role) {
      const coordinates = nodes.map((p) => [p.lon, p.lat])
      const closed =
        coordinates.length > 3 &&
        coordinates[0].every((n, i) => n === coordinates.at(-1)[i])
      const area = closed && !props.highway && role !== 'inner'
      features.push({
        type: 'Feature',
        properties: { ...props, role },
        geometry: area
          ? { type: 'Polygon', coordinates: [coordinates] }
          : { type: 'LineString', coordinates },
      })
    }
    if (e.type === 'node')
      features.push({
        type: 'Feature',
        properties: props,
        geometry: { type: 'Point', coordinates: [e.lon, e.lat] },
      })
    if (e.type === 'way' && e.geometry?.length > 1) line(e.geometry)
    if (e.type === 'relation' && Array.isArray(e.members))
      for (const m of e.members)
        if (m.geometry?.length > 1) line(m.geometry, m.role)
  }
  return {
    type: 'FeatureCollection',
    attribution:
      '© OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright',
    features,
  }
}
if (process.argv[2] === '--test') {
  const a = { lon: 102.71, lat: 25.05 },
    b = { lon: 102.71, lat: 25.06 },
    c = { lon: 102.72, lat: 25.06 }
  const data = convert({
    elements: [
      { type: 'node', id: 1, ...a },
      { type: 'way', id: 2, geometry: [a, b] },
      {
        type: 'relation',
        id: 3,
        members: [{ role: 'outer', geometry: [a, b, c, a] }],
      },
    ],
  })
  assert.deepEqual(
    data.features.map((f) => f.geometry.type),
    ['Point', 'LineString', 'Polygon'],
  )
} else {
  const file = process.argv[2]
  let data
  if (file) data = JSON.parse(await readFile(file, 'utf8'))
  else {
    const mirrors = [
      'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
      'https://overpass-api.de/api/interpreter',
    ]
    let lastErr
    for (const url of mirrors) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'User-Agent': 'YuantongMountain3D/1.0' },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(90000),
        })
        if (!res.ok) throw Error('Overpass HTTP ' + res.status + ' from ' + url)
        data = await res.json()
        break
      } catch (err) {
        lastErr = err
      }
    }
    if (!data) throw lastErr || Error('All Overpass mirrors failed')
  }
  if (data.remark || !data.elements?.length)
    throw Error(data.remark || '查询无结果，未写入文件')
  const dir = fileURLToPath(new URL('../survey/', import.meta.url))
  await mkdir(dir, { recursive: true })
  const result = convert(data)
  await writeFile(dir + 'kunming.geojson', JSON.stringify(result))
  console.log(
    result.features.length,
    'features. Check park boundary and coordinate system before use.',
  )
}
