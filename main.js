import * as T from 'three'
import { parkSound } from './sound.js'
import { MONKEY_STUDY } from './monkey.js'
import { mapSvg, measurements, inspectPoints, studyRuler } from './guide.js'
import { stops, walkStops, circuit, height } from './park.js'
import { build } from './scenery.js'
const $ = (s) => document.querySelector(s),
  canvas = $('#view'),
  dialog = $('#map')
const V = T.Vector3
const drawRuler = studyRuler(MONKEY_STUDY)
const footstep = parkSound($('#sound'))
let overhead = false,
  pin = null,
  phase = 0
let renderer
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: false })
} catch {
  $('#loading').firstChild.textContent = '设备无法启动 WebGL 2，请切换到'
  throw Error('WebGL 2 unavailable')
}
renderer.toneMapping = T.NeutralToneMapping
renderer.toneMappingExposure = 1.24
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(60, 1, 0.065, 850)
scene.background = new T.Color(0xb5e3f2)
scene.fog = new T.FogExp2(0xe5e9e6, 0.009)
const shadowOrigin = new V(1e4, 1e4, 1e4)
const sun = new T.DirectionalLight(0xffead0, 3.85)
scene.add(new T.HemisphereLight(0xe2edff, 0xe4c3ab, 1.96), sun, sun.target)
sun.castShadow = true
Object.assign(sun.shadow.camera, {
  left: -24,
  right: 24,
  top: 24,
  bottom: -24,
  near: 0.5,
  far: 150,
})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.026
sun.shadow.bias = -0.0003
renderer.shadowMap.type = T.PCFSoftShadowMap
let high = !/swiftshader|llvmpipe/i.test(
  renderer
    .getContext()
    .getParameter(
      renderer.getContext().getExtension('WEBGL_debug_renderer_info')
        ?.UNMASKED_RENDERER_WEBGL || 7937,
    ),
)
function resize() {
  const ratio = Math.min(devicePixelRatio, high ? 2 : 1)
  camera.far = high ? 235 : 106
  scene.fog.density = high ? 0.0085 : 0.016
  renderer.setPixelRatio(ratio)
  renderer.setSize(innerWidth, innerHeight, false)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = high
  renderer.shadowMap.needsUpdate = true
  scene.traverse((o) => {
    if (o.material) o.material.needsUpdate = true
  })
  $('#quality').textContent = '画质 · ' + (high ? '高清' : '标准')
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
$('#quality').onclick = () => {
  high = !high
  resize()
}
window.onresize = resize
resize()
const route = new T.CatmullRomCurve3(
  circuit.map(([x, z]) => new V(x, 0, z)),
  true,
)
route.arcLengthDivisions = 5000
const length = route.getLength(),
  arcs = route.getLengths()
for (const s of walkStops) {
  const index = circuit.findIndex(([x, z]) => s.x === x && s.z === z)
  s.m = arcs[Math.round((index / circuit.length) * (arcs.length - 1))]
}
const ready = new Promise((resolve) => {
  T.DefaultLoadingManager.onLoad = resolve
})
const { spinWheel, update: updateScene } = build(scene, route)
await ready
const petals = new T.InstancedMesh(
  new T.SphereGeometry(1, 5, 3),
  new T.MeshBasicMaterial({ color: 0xffc1cf }),
  380,
)
petals.frustumCulled = false
scene.add(petals)
const flake = new T.Object3D()
function fall(t) {
  petals.position.copy(camera.position)
  for (let i = 0; i < petals.count; i++) {
    flake.position.set(
      Math.sin(i * 45) * 12 + Math.sin(t + i) * 1.7,
      8 - ((t * (0.65 + (i % 5) * 0.13) + i * 1.43) % 10),
      Math.sin(i * 72) * 12 + Math.cos(t + i),
    )
    flake.rotation.set(t + i, i, t * 0.7)
    flake.scale.set(0.021, 0.004, 0.012)
    flake.updateMatrix()
    petals.setMatrixAt(i, flake.matrix)
  }
}
const chart = $('#chart'),
  list = $('#list')
chart.innerHTML = mapSvg(route)
measurements(dialog)
let lastDisplay = ''
let distance = 0,
  yaw = 0,
  auto = false,
  ride = false,
  angle = 0,
  index = 0,
  focus = true
const keys = new Set()
function play(value) {
  auto = value
  $('#play').textContent = auto ? 'Ⅱ　暂停' : '▶　自动游'
  if (auto) focus = false
}
function jump(i) {
  index = (i + stops.length) % stops.length
  const s = stops[index]
  pin = null
  overhead = false
  distance = s.m ?? 0
  yaw = 0
  pitch = 0
  ride = false
  focus = true
  angle = 0
  play(false)
  keys.clear()
  dialog.close()
  history.replaceState(null, '', '#' + s.id)
  update()
}
stops.forEach((s, i) => {
  const b = document.createElement('button')
  b.textContent = i + 1 + '　' + s.name
  b.onclick = () => jump(i)
  if (!s.isolated)
    chart.querySelector('[data-stop="' + i + '"]').onclick = () => {
      if (!$('#measure').open) jump(i)
    }
  else b.textContent = '猴山 · 独立研究'
  list.append(b)
})
inspectPoints(dialog, route, (info) => {
  jump(0)
  move(info.m)
  pin = info.point
  play(false)
  update()
  history.replaceState(null, '', location.pathname + location.search)
})
$('#back').onclick = () => $('#guide').click()
$('#vantage').onclick = () => {
  overhead = !overhead
  yaw = 0
  pitch = 0
  update()
}
function update() {
  $('i').style.width = (100 * distance) / length + '%'
  const display = [
    index,
    ride,
    overhead,
    pin?.row,
    Math.abs(distance - stops[index].m) > 14,
  ].join()
  if (display === lastDisplay) return
  lastDisplay = display
  const s = stops[index]
  $('#back').hidden = !pin
  $('#marker').hidden = true
  $('#vantage').hidden = !s.isolated
  $('#vantage').textContent = overhead ? '回到观景台' : '俯瞰岛体'
  document.body.classList.toggle('studying', !!s.isolated)
  $('#track').hidden = !!s.isolated || !!pin
  $('#play').hidden = !!s.isolated || !!pin
  $('#kind').textContent = pin
    ? '2022 年记录 · 位置示意'
    : s.isolated
      ? '无实测位置 · 假设尺寸'
      : ride
        ? '高空观景　/　摩天轮'
        : '0' +
          (index + 1) +
          '　/　' +
          s.category +
          (s.reference ? ' · 历史点位' : ' · 推定')
  $('#name').textContent = pin ? pin.name : ride ? '乘坐中' : s.name
  $('#ride').hidden = !!pin || s.id !== 'wheel' || Math.abs(distance - s.m) > 14
  $('#ride').textContent = ride ? '下车' : '乘坐摩天轮'
  $('#speed').hidden = !ride
  $('nav').hidden = ride
  $('nav').style.display = ride ? 'none' : 'inline-flex'
  $('#help').textContent = pin
    ? '标记仅指示方向 · 滚动继续'
    : s.isolated
      ? '岛径 ' +
        MONKEY_STUDY.islandRadius * 2 +
        ' m 与沟宽 ' +
        MONKEY_STUDY.ditchWidth +
        ' m 均为假设' +
        (overhead ? '' : ' · 拖动可环视')
      : ride
        ? '左右拖动环顾　·　按 Esc 下车'
        : '上下拖动或滚轮前行　·　左右拖动环顾'
  Array.from(list.children).forEach((b, i) =>
    b.classList.toggle('active', index === i),
  )
}
$('#guide').onclick = () => {
  play(false)
  keys.clear()
  const p = ride ? camera.position : route.getPointAt(distance / length)
  if (pin) {
    $('#measure').open = true
  }
  $('#dot').setAttribute(
    'visibility',
    stops[index].isolated ? 'hidden' : 'visible',
  )
  $('#dot').setAttribute('cx', p.x)
  $('#dot').setAttribute('cy', p.z)
  dialog.showModal()
}
$('#close').onclick = () => dialog.close()
$('#prev').onclick = () => jump(index - 1)
$('#next').onclick = () => jump(index + 1)
$('#play').onclick = () => {
  yaw = 0
  play(!auto)
}
$('#ride').onclick = () => {
  const board = !ride
  jump(index)
  ride = board
  update()
}
function move(step) {
  if (ride || stops[index].isolated) return
  pin = null
  phase += Math.abs(step) / 0.78
  focus = false
  distance = T.MathUtils.euclideanModulo(distance + step, length)
  index = walkStops.reduce((best, s, i) => {
    const diff = (p) =>
      Math.min(Math.abs(p.m - distance), length - Math.abs(p.m - distance))
    return diff(s) < diff(stops[best]) ? i : best
  }, 0)
  update()
}
let last,
  pitch = 0,
  immersive = false
$('#immerse').onclick = () => {
  immersive = !immersive
  document.body.classList.toggle('immersive', immersive)
  $('#immerse').textContent = immersive ? '退出沉浸' : '沉浸'
  if (!immersive) pitch = 0
}
canvas.onpointerdown = (e) => {
  play(false)
  last = e
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove = (e) => {
  if (!canvas.hasPointerCapture(e.pointerId) || !last) return
  yaw += (last.clientX - e.clientX) * 0.006
  if (stops[index].isolated && overhead) {
    yaw = 0
    pitch = 0
    return
  }
  if (pin || immersive || ride || stops[index].isolated)
    pitch = T.MathUtils.clamp(
      pitch + (e.clientY - last.clientY) * 0.005,
      -1,
      1.3,
    )
  else if (
    Math.abs(last.clientY - e.clientY) > Math.abs(last.clientX - e.clientX)
  )
    move((last.clientY - e.clientY) * 0.085)
  last = e
}
canvas.onwheel = (e) => {
  play(false)
  move(e.deltaY * 0.028)
}
window.onkeydown = (e) => {
  if (dialog.open) return
  if (e.key === 'Escape' && immersive) {
    $('#immerse').click()
    return
  }
  if (e.key === 'Escape' && ride) jump(index)
  if (e.key.startsWith('Arrow')) {
    e.preventDefault()
    keys.add(e.key)
    play(false)
  }
}
window.onkeyup = (e) => keys.delete(e.key)
window.onblur = () => keys.clear()
function fromHash() {
  jump(
    Math.max(
      0,
      stops.findIndex((s) => s.id === location.hash.slice(1)),
    ),
  )
}
window.onhashchange = fromHash
fromHash()
let fast = false
$('#speed').onclick = () => {
  fast = !fast
  $('#speed').textContent = fast ? '恢复原速' : '加速'
}
let previous = performance.now(),
  time = 0
function tick(now) {
  const dt = Math.min(0.12, (now - previous) / 1000)
  previous = now
  time += dt
  if (dialog.open) {
    requestAnimationFrame(tick)
    return
  }
  if (auto) move(dt * 2.5)
  if (keys.has('ArrowUp')) move(dt * 1.85)
  if (keys.has('ArrowDown')) move(-dt * 1.85)
  yaw += dt * 1.7 * (keys.has('ArrowLeft') - keys.has('ArrowRight'))
  angle += dt * (ride ? (fast ? 0.46 : 0.23) : 0.12)

  if (overhead) yaw = 0
  const s = stops[index],
    p = route.getPointAt(distance / length)
  if (s.isolated) p.set(s.x, 3.6, s.z)
  else p.y = height(p.x, p.z) + 1.71
  const target = route.getPointAt(((distance + 9) % length) / length)
  target.y = height(target.x, target.z) + 1.73
  const near = Math.min(
    Math.abs(distance - (s.m ?? 0)),
    length - Math.abs(distance - (s.m ?? 0)),
  )
  if (focus || (auto && near < 18 && !['sakura', 'crabapple'].includes(s.id))) {
    const [x, z] = s.look
    const aim = new V(
      x,
      height(x, z) +
        ({
          rhino: 0.65,
          monkey: 1.7,
          wheel: 12,
          gate: 4,
          hill: 3.5,
          memorial: 5,
        }[s.id] || 1.73),
      z,
    )
    target.lerp(aim, focus ? 1 : 1 - T.MathUtils.smoothstep(near, 3, 18))
  }
  const planView = s.isolated && overhead
  // Fit the moat on narrow displays without moving beyond the low-tier far plane.
  const zoom = planView ? Math.min(1, camera.aspect * 1.18) : 1
  if (camera.zoom !== zoom) {
    camera.zoom = zoom
    camera.updateProjectionMatrix()
  }
  scene.fog.density = planView ? 0.004 : high ? 0.0085 : 0.016
  if (planView) {
    p.set(s.look[0], 54, s.look[1] + 5)
    target.set(s.look[0], 0, s.look[1])
  }
  if (pin) {
    const [x, z] = pin.xy
    target.set(x, height(x, z) + 1.7, z)
  }
  if (!s.isolated && !ride && !pin) footstep(phase)
  const car = spinWheel(angle)
  if (ride) {
    p.copy(car)
    target
      .copy(p)
      .add(new V(-10, -Math.min(5, (p.y - height(p.x, p.z)) * 0.23), 4.8))
  }
  camera.position.copy(p)
  camera.lookAt(target)
  camera.rotateOnWorldAxis(new V(0, 1, 0), yaw)
  camera.rotateX(pitch)
  camera.updateMatrixWorld()
  updateScene(time, camera)
  drawRuler(camera, s.look, planView && !immersive)
  if (pin) {
    const marker = $('#marker')
    const screen = target.clone().project(camera)
    marker.hidden =
      screen.z > 1 ||
      screen.z < -1 ||
      Math.abs(screen.x) > 0.8 ||
      Math.abs(screen.y) > 0.85
    marker.style.left = (screen.x + 1) * 50 + '%'
    marker.style.top = (1 - screen.y) * 50 + '%'
    marker.textContent =
      pin.name +
      '　' +
      Math.round(Math.hypot(p.x - target.x, p.z - target.z)) +
      ' m'
  }
  const centre = s.isolated ? new V(s.look[0], 0, s.look[1]) : p
  if (
    shadowOrigin.distanceTo(centre) > (high ? 1 : 5) ||
    renderer.shadowMap.needsUpdate
  ) {
    shadowOrigin.copy(centre)
    sun.position.copy(centre).add(new V(34, 54, -22))
    sun.target.position.copy(centre)
    renderer.shadowMap.needsUpdate = true
  }
  if (!ride && !s.isolated && (distance < 100 || distance > length - 58)) {
    petals.visible = true
    fall(time)
    petals.instanceMatrix.needsUpdate = true
  } else petals.visible = false
  renderer.render(scene, camera)
  $('#loading').hidden = true
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
