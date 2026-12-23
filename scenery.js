import {approach,borderPlanting,bench,benchSite,isBench} from './garden.js'
import { habitat } from './wildlife.js'
import { grain, sky } from './materials.js'
import { buildArchitecture } from './architecture.js'
import { forest } from './forest.js'
import { pathMaterial,groundMaterial } from './surfaces.js'
import * as T from 'three'
import { height, stops, study } from './park.js'
const V = T.Vector3,
  pi = Math.PI
const shapes = {
  wood: new T.CylinderGeometry(0.74, 1, 1, 9),
  hedge: new T.PlaneGeometry(),
  leaf: new T.PlaneGeometry(),
  rock: new T.IcosahedronGeometry(1, 1),
  box: new T.BoxGeometry(),
  pole: new T.CylinderGeometry(0.78, 1, 1, 8),
  roof: new T.ConeGeometry(1, 1, 8),
}
const material = new T.MeshLambertMaterial({ flatShading: false })
const up = new V(0, 1, 0)
export function build(scene, route) {
  let seed = 437
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const tiles = [],
    groups = new Map(),
    dummy = new T.Object3D(),
    animations = []
  // Batch static objects by tile so distant woodland is culled.
  function add(shape, color, x, y, z, w, h, d, rotation = 0, parent) {
    const obj = parent
      ? new T.Mesh(
          shapes[shape],
          new T.MeshStandardMaterial({ color, flatShading: false }),
        )
      : dummy
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    if (typeof rotation === 'number') obj.rotation.set(0, rotation, 0)
    else obj.quaternion.copy(rotation)
    if (parent) {
      parent.add(obj)
      obj.castShadow = true
      return obj
    }
    const key = [shape, Math.floor(x / 38), Math.floor(z / 38)].join()
    if (!groups.has(key)) groups.set(key, { shape, items: [] })
    obj.updateMatrix()
    groups.get(key).items.push([obj.matrix.clone(), new T.Color(color)])
  }
  function beam(a, b, r, c, parent) {
    const dir = b.clone().sub(a),
      mid = a.clone().lerp(b, 0.5)
    return add(
      'pole',
      c,
      ...mid,
      r,
      dir.length(),
      r,
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
      parent,
    )
  }
  const ground = new T.PlaneGeometry(1250, 1150, 250, 230)
    .rotateX(-pi / 2)
    .translate(-100, 0, -130)
  const pos = ground.attributes.position,
    colors = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i)
    pos.setY(i, height(x, z))
    colors.push(
      ...new T.Color(0xf1e5bb).multiplyScalar(
        0.86 + 0.1 * Math.sin(x * 0.2) + rand() * 0.17,
      ),
    )
  }
  // Keep the disconnected scale study out of the park's map and excavate its ditch.
  const faces=[]
  for(let i=0;i<ground.index.count;i+=3){
    const ids=[ground.index.getX(i),ground.index.getX(i+1),ground.index.getX(i+2)]
    const x=ids.reduce((v,j)=>v+pos.getX(j),0)/3
    const z=ids.reduce((v,j)=>v+pos.getZ(j),0)/3
    if(Math.hypot(x-study.look[0],z-study.look[1])>27)faces.push(...ids)
  }
  ground.setIndex(faces)
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  ground.computeVertexNormals()
  const land=new T.Mesh(ground,groundMaterial())
  land.receiveShadow = true
  scene.add(land)
  // Bake a soft canopy shadow into the terrain for the standard quality tier.
  const shade = ground.attributes.color
  function shadeGround(x, z, r) {
    const col = Math.round((x + 725) / 5),
      row = Math.round((z + 705) / 5)
    for (let j = row - 2; j <= row + 2; j++)
      for (let i = col - 2; i <= col + 2; i++) {
        const idx = j * 251 + i
        const factor = Math.min(
          1,
          0.57 + (Math.hypot(pos.getX(idx) - x, pos.getZ(idx) - z) * 0.43) / r,
        )
        if (factor < 1)
          shade.setXYZ(
            idx,
            ...[shade.getX(idx), shade.getY(idx), shade.getZ(idx)].map((c) =>
              Math.max(0.06, c * factor),
            ),
          )
      }
  }
  const updateSky = sky(scene)
  const wind={value:0}
  const trees=forest(scene,wind)
  const special={
    rock:new T.MeshLambertMaterial({map:grain('sand')}),
    wood:new T.MeshLambertMaterial({map:grain('bark')}),
    hedge:trees.hedge,
    leaf:trees.hedge,
  }
  for(const geo of [shapes.hedge,shapes.leaf]){
   geo.setAttribute('color',new T.Float32BufferAttribute([.96,.96,.96,.96,.96,.96,.29,.29,.29,.29,.29,.29],3))
  }
  function spray(p, kind, size, azimuth, lean) {
    const q = new T.Quaternion().setFromEuler(
      new T.Euler(lean, azimuth, rand() - 0.5, 'YXZ'),
    )
    const mid = new V(0, size * 0.48, 0).applyQuaternion(q).add(p)
    add(
      kind,
      new T.Color().setScalar(0.71 + rand() * 0.36),
      ...mid,
      size * 1.18,
      size,
      1,
      q,
    )
  }
  function tree(x,z,kind,size,near=false){
   shadeGround(x+.3,z+.3,3.3*size)
   trees.plant(x,z,kind,size,near)
  }
  const length = route.getLength()
  function frame(m) {
    const t = (m % length) / length,
      p = route.getPointAt(t),
      v = route.getTangentAt(t)
    return (offset) => new V(p.x + offset * v.z, 0, p.z - offset * v.x)
  }
  const clear = (x, z) =>
    stops.some((s) => {
      if (['sakura', 'crabapple'].includes(s.id)) return false
      const [tx, tz] = s.look
      if(s.isolated)return Math.hypot(x-tx,z-tz)<36
      return (
        Math.hypot(x - tx, z - tz) < (s.id === 'wheel' ? 22 : 12) ||
        Math.hypot(x - (tx + s.x) / 2, z - (tz + s.z) / 2) <
          (s.id === 'wheel' ? 17 : 14)
      )
    })
  const road = [],
    indices = [],
    uv = []
  for (let j = 0, n = Math.ceil(length); j <= n; j++) {
    const at = frame((j * length) / n)
    for (const side of [-1, 1]) {
      let { x, z } = at(side * 2.55)
      road.push(x, height(x, z) + 0.09, z)
      uv.push((side + 1) / 2, j / 4)
      if ((j+(side===1?4:1))%8===0&&!isBench(j,side)) {
        const p = at(side * (3.53 + rand() * 1.24))
        if (!clear(p.x, p.z))
          tree(
            p.x,
            p.z,
            j < 50 || j>n-58 ? 0 : j < 109 ? 1 : 2,
            0.96 + rand() * 0.23,
            true,
          )
      }
      if (j % 42 === (side===1?18:39) && !clear(x, z)) {
        const y = height(x, z)
        add('pole', 0x343d3a, x, y + 1.35, z, 0.065, 2.7, 0.065)
        add('pole', 0x333634, x, y + 0.29, z, 0.136, 0.68, 0.136)
        add('box', 0x323b37, x, y + 2.54, z, 0.45, 0.075, 0.45)
        add('box', 0xf1deb7, x, y + 2.84, z, 0.37, 0.55, 0.37)
        for (const dx of [-0.19, 0.19])
          for (const dz of [-0.19, 0.19])
            add('box', 0x383b35, x + dx, y + 2.84, z + dz, 0.034, 0.59, 0.034)
        add('roof', 0x314b46, x, y + 3.24, z, 0.47, 0.3, 0.47)
      }
      const tangent = route.getTangentAt(j / n)
      const angle = Math.atan2(tangent.x, tangent.z)
      add('box', 0x9b978c, x, height(x, z) + 0.12, z, 0.18, 0.24, 1.03, angle)
      if(benchSite(j,side)&&!clear(x,z))bench(add,at(side*2.97),angle,side)
      if (!clear(x, z)&&!isBench(j,side))
        for (let k = 0; k < 4; k++) {
          const q = at(side * (3.13 + rand() * 0.61))
          q.y = height(q.x, q.z) - 0.09
          spray(q, 'hedge', 0.71 + rand() * 0.55, angle + k * 1.53, 0.55)
        }
    }
    const i = j * 2
    if (j < n) indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3)
  }
  const path = new T.BufferGeometry()
  path.setAttribute('position', new T.Float32BufferAttribute(road, 3))
  path.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  path.setIndex(indices)
  path.computeVertexNormals()
  const walk = new T.Mesh(path,pathMaterial())
  walk.receiveShadow = true
  scene.add(walk)
  for(const s of stops)if(['wheel','memorial'].includes(s.id))approach(scene,s,walk.material,add)
  const samples = route.getSpacedPoints(Math.ceil(length / 5))
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 1110 - 695,
      z = rand() * 746 - 486
    if (
      !clear(x, z) &&
      samples.every((p) => (x - p.x) ** 2 + (z - p.z) ** 2 > 68)
    ) {
      tree(x, z, rand() < 0.13 ? 0 : 2, 0.8 + rand() * 1.65)
      for (let j = 0; j < 6; j++) {
        const a = j * 2.4
        const px = x + Math.sin(a) * 2,
          pz = z + Math.cos(a) * 2
        spray(
          new V(px, height(px, pz) - 0.15, pz),
          'hedge',
          1.2 + rand() * 1.7,
          a,
          0.63,
        )
      }
    }
  }
  for (let j = 0; j < 106; j += 5) {
    for (const side of [-1, 1]) {
      const p = frame(j)(side * (9 + rand() * 8))
      if (clear(p.x, p.z)) continue
      tree(p.x, p.z, rand() < 0.5 ? 2 : 0, 1.1 + rand() * 0.72)
      for (let k = 0; k < 6; k++)
        spray(
          new V(p.x, height(p.x, p.z) - 0.12, p.z),
          'hedge',
          1.9 + rand() * 1.3,
          k,
          0.73,
        )
    }
  }
  // Keep the backdrop dense beyond the clear sightline at each exhibit.
  for (const stop of stops.filter((s) => s.category === '动物')) {
    const [x, z] = stop.look
    const a = Math.atan2(x - stop.x, z - stop.z)
    for (let j = -10; j <= 10; j++) {
      const b = a + j * 0.147,
        r = 14 + rand() * 5
      const px = x + Math.sin(b) * r,
        pz = z + Math.cos(b) * r
      if (samples.some((p) => Math.hypot(p.x - px, p.z - pz) < 6)) continue
      tree(px, pz, 2, 1.15 + rand())
      for (let k = 0; k < 8; k++)
        spray(
          new V(px, height(px, pz) - 0.2, pz),
          'leaf',
          3 + rand() * 2,
          k,
          0.75,
        )
    }
  }
  for(let j=0;j<56;j++){
    const a=j*2.4,r=38+rand()*25
    tree(study.look[0]+Math.sin(a)*r,study.look[1]+Math.cos(a)*r,2,1.6+rand())
  }
  const spinWheel=buildArchitecture(scene,stops,height)
  for (const s of stops)if(['monkey','elephant','rhino'].includes(s.id))animations.push(habitat(scene,s,add,beam))
  const drawTrees=trees.finish()
  const garden=borderPlanting(scene,route,wind,clear)
  for (const { shape, items } of groups.values()) {
    const mesh = new T.InstancedMesh(
      shapes[shape],
      special[shape] || material,
      items.length,
    )
    items.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c)
    })
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData.shortRange=shape==='hedge'||shape==='leaf'
    scene.add(mesh)
    mesh.computeBoundingSphere()
    tiles.push(mesh)
  }
  return {spinWheel,update(time,camera){
    wind.value=time
    updateSky(camera)
    drawTrees(camera)
    garden(camera.position)
    for (const tile of tiles)
      tile.visible =
        tile.boundingSphere.center.distanceTo(camera.position) <
        (tile.userData.shortRange ? 55 : camera.far) + tile.boundingSphere.radius
    animations.forEach((fn) => fn(time))
  }}
}
