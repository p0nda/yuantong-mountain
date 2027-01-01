import * as T from 'three'
const V = T.Vector3
const tau = Math.PI * 2,
  up = new V(0, 1, 0)
const iron = 0x603e32
// All the rails, suspension members and ladder rungs share instanced stock.
function steel(root) {
  const pieces = [],
    obj = new T.Object3D()
  function rod(a, b, r = 0.03, color = iron) {
    const d = b.clone().sub(a)
    obj.position.copy(a).lerp(b, 0.5)
    obj.scale.set(r, d.length() + r * 0.45, r)
    obj.quaternion.setFromUnitVectors(up, d.normalize())
    obj.updateMatrix()
    pieces.push([obj.matrix.clone(), new T.Color(color)])
  }
  function finish() {
    const frame = new T.InstancedMesh(
      new T.CylinderGeometry(1, 1, 1, 8),
      new T.MeshStandardMaterial({ roughness: 0.68, metalness: 0.37 }),
      pieces.length,
    )
    pieces.forEach(([m, c], i) => {
      frame.setMatrixAt(i, m)
      frame.setColorAt(i, c)
    })
    frame.castShadow = frame.receiveShadow = true
    root.add(frame)
  }
  return { rod, finish }
}

export function buildSafetyRail(root, wall, offset, y) {
  const { rod, finish } = steel(root)
  const along = (poly, i, t, h) => {
    const a = poly[i],
      b = poly[(i + 1) % poly.length]
    return new V(a[0] + (b[0] - a[0]) * t, y + h, a[1] + (b[1] - a[1]) * t)
  }
  const fence = offset(wall, 0.26),
    lip = offset(wall, -0.5),
    tip = offset(wall, -0.97)
  for (let i = 0; i < wall.length; i++) {
    const span = along(fence, i, 0, 0).distanceTo(along(fence, i, 1, 0))
    const n = Math.ceil(span / 0.225)
    rod(along(fence, i, 0, 0.96), along(fence, i, 1, 0.96), 0.067, 0xe7e4d8)
    rod(along(lip, i, 0, 0.48), along(lip, i, 1, 0.48), 0.036)
    rod(along(tip, i, 0, 0.94), along(tip, i, 1, 0.94), 0.009, 0xbfbdb2)
    rod(along(fence, i, 0, 0.59), along(fence, i, 1, 0.59), 0.022, 0x918e86)
    for (let j = 0; j < n; j++) {
      const t = j / n
      if (j % 6 === 0)
        rod(along(fence, i, t, 0.22), along(fence, i, t, 0.96), 0.045, 0xaeaaa4)
      rod(along(fence, i, t, 0.48), along(lip, i, t, 0.48), 0.014)
      rod(along(lip, i, t, 0.48), along(tip, i, t, 0.94), 0.014)
    }
  }
  finish()
  // Photograph 01 shows this small green sign fixed to the angled grille.
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 240
  const c = canvas.getContext('2d')
  c.fillStyle = '#164b3b'
  c.fillRect(0, 0, 640, 240)
  c.strokeStyle = '#cee3d1'
  c.lineWidth = 3
  c.strokeRect(10, 10, 620, 220)
  c.fillStyle = 'white'
  c.font = 'bold 54px "Noto Sans CJK SC", sans-serif'
  c.fillText('文明参观  禁止投喂', 26, 112)
  c.font = '27px sans-serif'
  c.fillText('Please do not feed the monkeys', 30, 179)
  c.beginPath()
  c.arc(547, 122, 61, 0, tau)
  c.fill()
  c.fillStyle = '#1f2d25'
  c.font = 'bold 64px sans-serif'
  c.fillText('!', 535, 144)
  c.strokeStyle = '#b22c25'
  c.lineWidth = 12
  c.stroke()
  c.beginPath()
  c.moveTo(503, 78)
  c.lineTo(591, 166)
  c.stroke()
  const sign = new T.CanvasTexture(canvas)
  sign.colorSpace = T.SRGBColorSpace
  sign.anisotropy = 4
  const plaque = new T.Mesh(
    new T.PlaneGeometry(0.87, 0.326),
    new T.MeshStandardMaterial({ map: sign, side: T.DoubleSide }),
  )
  const i = 17
  const start = along(tip, i, 0.05, 0.94),
    end = along(tip, i, 0.35, 0.94)
  const a = along(lip, i, 0.23, 0.49),
    b = along(tip, i, 0.23, 0.96)
  const vertical = b.clone().sub(a).normalize()
  const normal = end.sub(start).normalize().cross(vertical).normalize()
  // Read from the promenade, on the outer side of the wall.
  if (normal.x * a.x + normal.z * a.z < 0) normal.negate()
  const horizontal = vertical.clone().cross(normal)
  plaque.quaternion.setFromRotationMatrix(
    new T.Matrix4().makeBasis(horizontal, vertical, normal),
  )
  plaque.position.copy(a).lerp(b, 0.55).addScaledVector(normal, 0.025)
  root.add(plaque)
  const notice = document.createElement('canvas')
  notice.width = 480
  notice.height = 270
  const ctx = notice.getContext('2d')
  ctx.fillStyle = '#e8e4cf'
  ctx.fillRect(0, 0, 480, 270)
  ctx.lineWidth = 8
  ctx.strokeStyle = '#b9a178'
  ctx.strokeRect(4, 4, 472, 262)
  ctx.fillStyle = '#eac037'
  ctx.strokeStyle = '#2a241f'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(90, 48)
  ctx.lineTo(164, 181)
  ctx.lineTo(17, 181)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#24221c'
  ctx.font = 'bold 92px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('!', 90, 163)
  ctx.font = 'bold 54px "Noto Sans CJK SC", sans-serif'
  ctx.fillText('高压危险', 316, 80)
  ctx.fillText('禁止攀爬', 316, 155)
  ctx.font = 'bold 29px sans-serif'
  ctx.fillText('High voltage · Do not climb', 240, 228)
  const noticeMap = new T.CanvasTexture(notice)
  noticeMap.colorSpace = T.SRGBColorSpace
  noticeMap.anisotropy = 4
  const warning = new T.Mesh(
    new T.PlaneGeometry(0.53, 0.298),
    new T.MeshStandardMaterial({ map: noticeMap, side: T.DoubleSide }),
  )
  warning.quaternion.copy(plaque.quaternion)
  warning.position.copy(plaque.position).addScaledVector(horizontal, -2.15)
  root.add(warning)
}

// The tower, ropes, and pool are inferred from the photographs. The column
// heights are scene parameters, not measurements in the OSM source.
export function buildClimbingFrames(root, ground, pond, stone) {
  const { rod, finish } = steel(root)
  const floor = (x, z) => ground(x, z)?.point.y ?? -1
  const towerX = 7.4,
    towerZ = -0.2,
    base = floor(towerX, towerZ)
  const tower = (h, r = 0, a = 0) =>
    new V(towerX + r * Math.cos(a), base + h, towerZ + r * Math.sin(a))
  rod(tower(-0.22), tower(8.45), 0.185)
  for (const [h, r] of [
    [2.35, 1.44],
    [5.44, 2.02],
  ]) {
    const n = 36
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = a + tau / n
      for (const dh of [0, 0.48])
        rod(tower(h + dh, r, a), tower(h + dh, r, b), 0.035)
      if (i % 3 === 0) {
        rod(tower(h, r, a), tower(h + 0.48, r, a), 0.029)
        rod(tower(h), tower(h, r, a), 0.032)
        if (i % 6 === 0) rod(tower(h - r * 0.72), tower(h, r * 0.87, a), 0.051)
      }
    }
  }
  const roof = new T.Mesh(
    new T.ConeGeometry(1.38, 1.52, 8),
    new T.MeshStandardMaterial({
      color: 0x704a3c,
      roughness: 0.68,
      metalness: 0.32,
      flatShading: true,
    }),
  )
  roof.position.copy(tower(7.99))
  root.add(roof)
  roof.castShadow = roof.receiveShadow = true
  for (let k = 0; k < 8; k++)
    rod(tower(7.23, 1.38, (k * tau) / 8), tower(8.78), 0.022, 0x472b20)
  const post = (x, z, h) => new V(x, h, z)
  for (const [x, z, h] of [
    [-11.9, 1.4, 5.42],
    [-9.1, 0.4, 5.12],
    [-7.7, -1.45, 4.81],
  ]) {
    rod(post(x, z, floor(x, z) - 0.27), post(x, z, h), 0.087)
    for (const y of [h - 0.24, h - 1.34])
      rod(post(x, z, y - 0.06), post(x, z, y + 0.06), 0.107, 0x432f27)
  }
  // Parallel sagging cables share rung parameters, so the bridge cannot
  // separate under the effect of its own curvature.
  function rope(a, b, sag, lane = 0) {
    function at(t) {
      const p = a.clone().lerp(b, t)
      p.y -= sag * 4 * t * (1 - t)
      p.z += lane
      return p
    }
    for (let i = 0; i < 32; i++)
      rod(at(i / 32), at((i + 1) / 32), 0.019, 0x372826)
    return at
  }
  const left = post(-7.7, -1.45, 4.23),
    right = tower(5.44, 2, Math.PI)
  const a = rope(left, right, 1.24, -0.32),
    b = rope(left, right, 1.24, 0.32)
  for (let i = 0; i <= 26; i++) rod(a(i / 26), b(i / 26), 0.03)
  rope(post(-11.9, 1.4, 4.9), post(-9.1, 0.4, 4.7), 0.3)
  rope(post(-9.1, 0.4, 4.7), post(-7.7, -1.45, 4.23), 0.29)
  rope(post(-9.1, 0.4, 4.28), tower(2.85, 1.44, Math.PI), 0.99)
  rope(post(-11.9, 1.4, 4.16), tower(5.92, 2, Math.PI * 0.77), 1.47)
  rope(tower(5.92, 2, 0.26), post(15, -2, floor(15, -2) - 0.14), 0.54)
  // Angular masonry coping around the basin. The bottom of each block
  // sinks into the excavated rim instead of floating above it like a pipe.
  const edge = (a) => {
    const r = 1 + 0.047 * Math.cos(3 * a - 0.4) + 0.033 * Math.sin(5 * a + 0.6)
    return new V(
      pond.u + r * pond.rx * Math.cos(a),
      pond.y - 0.125,
      pond.v + r * pond.rz * Math.sin(a),
    )
  }
  const rim = new T.Shape()
  const curb = new T.BoxGeometry()
  curb.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      new Float32Array(curb.attributes.position.count * 3).fill(1),
      3,
    ),
  )
  const border = new T.InstancedMesh(curb, stone, 18)
  const block = new T.Object3D()
  for (let i = 0; i < 18; i++) {
    const p = edge((tau * i) / 18),
      q = edge((tau * (i + 1)) / 18)
    if (i === 0) rim.moveTo(p.x, -p.z)
    else rim.lineTo(p.x, -p.z)
    block.position.copy(p).lerp(q, 0.5)
    block.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x)
    block.scale.set(
      p.distanceTo(q) + 0.04,
      0.48 + 0.035 * Math.cos(i * 3),
      0.215,
    )
    block.updateMatrix()
    border.setMatrixAt(i, block.matrix)
    border.setColorAt(i, new T.Color(i % 3 === 0 ? 0xc49f96 : 0xe2c3b8))
  }
  rim.closePath()
  root.add(border)
  border.castShadow = border.receiveShadow = true
  const pool = new T.Mesh(
    new T.ShapeGeometry(rim).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({
      color: 0x72a1aa,
      roughness: 0.09,
      metalness: 0.26,
      envMapIntensity: 1.32,
      side: T.DoubleSide,
    }),
  )
  const ripples = { value: 0 }
  pool.material.customProgramCacheKey = () => 'monkey-shallow-pool'
  pool.material.onBeforeCompile = (shader) => {
    shader.uniforms.uPoolClock = ripples
    shader.vertexShader =
      'varying vec2 poolCoords;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n poolCoords=position.xz;',
      )
    shader.fragmentShader =
      'varying vec2 poolCoords; uniform float uPoolClock;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      vec2 p = poolCoords;
      float t=uPoolClock;
      vec2 r=vec2(cos(p.x*16.+sin(p.y*12.+t)+t*1.7),sin(p.y*21.-p.x*7.+t*2.1));
      normal=normalize(normal+mat3(viewMatrix)*vec3(r.x,0.,r.y)*.05);
    `,
      )
  }
  pool.position.y = pond.y
  pool.receiveShadow = true
  root.add(pool)
  finish()
  return { towerSeat: tower(5.49, 1.65, Math.PI / 2), ripples }
}
