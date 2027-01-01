import { createFilmPass } from './optics.js'
import { binoculars } from './binoculars.js'
import * as T from 'three'
import { parkSound } from './sound.js'
import { MONKEY_INFO } from './monkey.js'
import { mapSvg, measurements, inspectPoints, studyRuler } from './guide.js'
import { parkEnvironment } from './materials.js'
import {
  BASE_ELEVATION,
  stops,
  walkStops,
  circuit,
  height,
  rawElevation,
  LEVELS,
} from './park.js'
import { build } from './scenery.js'

const $ = (s) => document.querySelector(s),
  canvas = $('#view'),
  dialog = $('#map')
const V = T.Vector3
const drawRuler = studyRuler(MONKEY_INFO)
const footstep = parkSound($('#sound'))
let optics = false,
  overhead = false,
  pin = null,
  phase = 0
let renderer
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: false })
} catch {
  $('#loading').firstChild.textContent = '设备无法启动 WebGL 2，请切换到'
  throw Error('WebGL 2 unavailable')
}
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.24
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(60, 1, 0.065, 950)
const renderFrame = createFilmPass(renderer)
parkEnvironment(scene, renderer)
scene.environmentIntensity = 0.4
scene.background = new T.Color(0xb5e3f2)
scene.fog = new T.FogExp2(0xe5e9e6, 0.0065)
const shadowOrigin = new V(1e4, 1e4, 1e4)
const sunOffset = new V(42, 62, -26)
const sun = new T.DirectionalLight(0xffead0, 3.85)
const hemi = new T.HemisphereLight(0xe2edff, 0xe4c3ab, 1.96)
scene.add(hemi, sun, sun.target)
sun.castShadow = true
Object.assign(sun.shadow.camera, {
  left: -30,
  right: 30,
  top: 30,
  bottom: -30,
  near: 0.5,
  far: 165,
})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.022
sun.shadow.bias = -0.00012
renderer.shadowMap.type = T.PCFSoftShadowMap

let sunset = false
let high = !/swiftshader|llvmpipe/i.test(
  renderer
    .getContext()
    .getParameter(
      renderer.getContext().getExtension('WEBGL_debug_renderer_info')
        ?.UNMASKED_RENDERER_WEBGL || 7937,
    ),
)
function applyMood() {
  const f = sunset ? 1 : 0
  sunOffset.set(sunset ? -58 : 42, sunset ? 16 : 62, sunset ? -24 : -26)
  sun.color.setHex(sunset ? 0xffa85c : 0xffead0)
  sun.intensity = sunset ? 3.3 : 3.25
  scene.environmentIntensity = sunset ? 0.27 : 0.56
  hemi.color.setHex(sunset ? 0xffb38a : 0xe2edff)
  hemi.groundColor.setHex(sunset ? 0x6a4f44 : 0xe4c3ab)
  hemi.intensity = sunset ? 1.24 : 1.08
  scene.fog.color.setHex(sunset ? 0xeab08a : 0xe5e9e6)
  scene.background.setHex(sunset ? 0xe69f78 : 0xb5e3f2)
  renderer.toneMappingExposure = sunset ? 1.04 : 0.91
  $('#mood').textContent = '光影 · ' + (sunset ? '黄昏' : '春日')
  shadowOrigin.set(1e4, 1e4, 1e4)
  if (typeof setSceneMood === 'function')
    setSceneMood(f, sunOffset, scene.fog.color, scene.fog.density)
}
function resize() {
  const pixelBudget = high ? 3600000 : 1360000
  const ratio = Math.min(
    devicePixelRatio,
    high ? 2 : 1,
    Math.sqrt(pixelBudget / (innerWidth * innerHeight)),
  )
  camera.far = high ? 420 : 155
  scene.fog.density = high ? 0.0048 : 0.0108
  renderer.setPixelRatio(ratio)
  renderer.setSize(innerWidth, innerHeight, false)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = high
  renderer.shadowMap.needsUpdate = true

  $('#quality').textContent = '画质 · ' + (high ? '高清' : '标准')
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
$('#quality').onclick = () => {
  high = !high
  resize()
}
$('#mood').onclick = () => {
  sunset = !sunset
  applyMood()
}
window.onresize = resize
resize()

// Gentle curve through the mapped route and the east forecourt (centripetal avoids overshoot loops).
const route = new T.CatmullRomCurve3(
  circuit.map(([x, z]) => new V(x, 0, z)),
  true,
  'centripetal',
  0.35,
)
route.arcLengthDivisions = 6000
const length = route.getLength(),
  arcs = route.getLengths()
for (const s of walkStops) {
  const idx =
    s.routeIndex ?? circuit.findIndex(([x, z]) => s.x === x && s.z === z)
  s.m = arcs[Math.round((idx / circuit.length) * (arcs.length - 1))]
}

const ready = new Promise((resolve) => {
  T.DefaultLoadingManager.onLoad = resolve
})
const {
  spinWheel,
  spinSwing,
  setMood: setSceneMood,
  update: updateScene,
} = build(scene, route)
await ready
const lens = binoculars(scene, document)
applyMood()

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
  ride = null,
  angle = 0,
  swingAngle = 0,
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
  optics = false
  overhead = false
  distance = s.m ?? 0
  yaw = 0
  pitch = 0
  ride = null
  focus = true
  angle = 0
  swingAngle = 0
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
  const badge = chart.querySelector('[data-stop="' + i + '"]')
  if (badge)
    badge.onclick = () => {
      if (!$('#measure').open) jump(i)
    }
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
$('#binoculars').onclick = () => {
  const i = index
  const next = !optics
  jump(i)
  optics = next
  if (optics) lens.open(stops[index].id)
  update()
}
$('#subject').onclick = () => {
  if (!optics) return
  yaw = pitch = 0
  lens.cycle()
}
$('#vantage').onclick = () => {
  optics = false
  play(false)
  overhead = !overhead
  yaw = 0
  pitch = 0
  update()
}

function nearStop(s, tol = 22) {
  return (
    Math.min(Math.abs(distance - s.m), length - Math.abs(distance - s.m)) < tol
  )
}

function update() {
  $('i').style.width = (100 * distance) / length + '%'
  const s = stops[index]
  const atMonkey = !!s.isMonkey && nearStop(s, 24)
  const atWheel = s.id === 'wheel' && nearStop(s, 24)
  const pos = route.getPointAt(distance / length)
  const alt = Math.round(rawElevation(pos.x, pos.z))
  const animal = lens.available(s.id) && nearStop(s, 16)
  const display = [
    index,
    optics,
    animal,
    ride,
    overhead,
    pin?.row,
    atMonkey,
    atWheel,
    alt,
    sunset,
  ].join()
  if (display === lastDisplay) return
  lastDisplay = display
  $('#binoculars').hidden = !!pin || !!ride || overhead || !animal
  $('#binoculars').textContent = optics ? '收起望远镜' : '望远镜'
  $('#binoculars').setAttribute('aria-pressed', String(optics))
  lens.show(optics)
  document.body.classList.toggle('observing', optics)
  $('#back').hidden = !pin
  $('#marker').hidden = true
  $('#vantage').hidden = !!ride || !!pin || !atMonkey
  $('#vantage').textContent = overhead ? '回到观景台' : '俯瞰猴山'
  document.body.classList.toggle('studying', overhead)
  $('#track').hidden = overhead || !!pin || !!ride
  $('#play').hidden = overhead || !!pin || !!ride
  $('#kind').textContent = pin
    ? `2022 年校正点位 · 海拔 ${alt} m`
    : ride === 'wheel'
      ? `高空观景 / 42m 摩天轮 · 海拔 ${Math.round(camera.position.y + BASE_ELEVATION)} m`
      : ride === 'swing'
        ? `游乐体验 / 飓风飞椅 · 海拔 ${alt} m`
        : `${String(index + 1).padStart(2, '0')} / ${s.category} · 海拔 ${alt} m`
  $('#name').textContent = pin
    ? pin.name
    : ride === 'wheel'
      ? '高空游览车'
      : ride === 'swing'
        ? '飓风飞椅'
        : s.name
  $('#ride').hidden = !!pin || ride === 'swing' || !atWheel
  $('#ride').textContent = ride === 'wheel' ? '下车' : '乘坐摩天轮'
  $('#swing').hidden = !!pin || ride === 'wheel' || !atWheel
  $('#swing').textContent = ride === 'swing' ? '下车' : '乘坐飓风飞椅'
  $('#speed').hidden = !ride
  $('nav').hidden = !!ride
  $('nav').style.display = ride ? 'none' : 'inline-flex'
  $('#help').textContent = pin
    ? '标记仅指示方向 · 滚动继续'
    : optics
      ? '拖动观察 · 滚轮变焦 · Esc 退出'
      : overhead
        ? `地图挡墙 ${MONKEY_INFO.wallLen}×${MONKEY_INFO.wallWid} m · 岩体 ${MONKEY_INFO.rockLen}×${MONKEY_INFO.rockWid} m`
        : ride
          ? '左右拖动环顾　·　按 Esc 下车'
          : 'WASD / 方向键 / 滚轮漫游　·　拖动环顾'
  Array.from(list.children).forEach((b, i) =>
    b.classList.toggle('active', index === i),
  )
}

$('#guide').onclick = () => {
  play(false)
  keys.clear()
  const p = ride ? camera.position : route.getPointAt(distance / length)
  if (pin) $('#measure').open = true
  $('#dot').setAttribute('visibility', 'visible')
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
  const board = ride !== 'wheel'
  if (board) {
    overhead = false
    focus = false
    play(false)
    yaw = 0
    pitch = 0
    angle = 1.65
    ride = 'wheel'
  } else {
    ride = null
    jump(index)
  }
  update()
}
$('#swing').onclick = () => {
  const board = ride !== 'swing'
  if (board) {
    overhead = false
    focus = false
    play(false)
    yaw = 0
    pitch = 0
    ride = 'swing'
  } else {
    ride = null
    jump(index)
  }
  update()
}

function move(step) {
  if (ride || overhead) return
  optics = false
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
  yaw += (last.clientX - e.clientX) * (optics ? 0.004 / lens.zoom : 0.006)
  if (overhead) {
    yaw = 0
    pitch = 0
    return
  }
  if (pin || immersive || ride || optics)
    pitch = T.MathUtils.clamp(
      pitch + (e.clientY - last.clientY) * (optics ? 0.004 / lens.zoom : 0.005),
      -1,
      1.3,
    )
  else if (
    Math.abs(last.clientY - e.clientY) > Math.abs(last.clientX - e.clientX)
  )
    move((last.clientY - e.clientY) * 0.09)
  last = e
}
canvas.onwheel = (e) => {
  play(false)
  if (optics) {
    e.preventDefault()
    lens.change(Math.exp(-e.deltaY * 0.002))
  } else move(e.deltaY * 0.03)
}
window.onkeydown = (e) => {
  if (dialog.open) return
  if (e.key === 'Escape' && immersive) {
    $('#immerse').click()
    return
  }
  if (
    (e.key === 'Escape' && optics) ||
    (e.code === 'KeyF' && !$('#binoculars').hidden && !e.repeat)
  ) {
    $('#binoculars').click()
    return
  }
  if (e.key === 'Escape' && ride) {
    ride = null
    jump(index)
    return
  }
  if (e.code === 'Space' && !ride && !overhead) {
    e.preventDefault()
    $('#play').click()
    return
  }
  if (
    e.key.startsWith('Arrow') ||
    ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(e.code)
  ) {
    if (e.key.startsWith('Arrow')) e.preventDefault()
    keys.add(e.code)
    play(false)
  }
}
window.onkeyup = (e) => keys.delete(e.code)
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

function inBlossomArea(x, z) {
  return (
    (x > 5 && x < 265 && z > -168 && z < 98) ||
    (x > 335 && x < 448 && z > 180 && z < 248)
  )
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
  const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 2.4 : 1.0
  if (auto) move(dt * 3.0)
  if (keys.has('ArrowUp') || keys.has('KeyW')) move(dt * 2.4 * boost)
  if (keys.has('ArrowDown') || keys.has('KeyS')) move(-dt * 2.4 * boost)
  yaw +=
    dt *
    (optics ? 1.7 / lens.zoom : 1.7) *
    ((keys.has('ArrowLeft') || keys.has('KeyA')) -
      (keys.has('ArrowRight') || keys.has('KeyD')))
  angle += dt * (ride === 'wheel' ? (fast ? 0.36 : 0.16) : 0.08)
  swingAngle += dt * (ride === 'swing' ? (fast ? 1.9 : 1.05) : 0.65)

  if (overhead) yaw = 0
  const s = stops[index]
  const p = route.getPointAt(distance / length)
  const eyeH =
    s.zoom && focus
      ? s.isMonkey
        ? 1.91
        : 1.95
      : s.id === 'memorial' && focus
        ? 1.88
        : 1.72
  p.y = height(p.x, p.z) + eyeH
  const target = route.getPointAt(((distance + 10) % length) / length)
  target.y = height(target.x, target.z) + 1.72
  const near = Math.min(
    Math.abs(distance - (s.m ?? 0)),
    length - Math.abs(distance - (s.m ?? 0)),
  )
  if (focus || (auto && near < 20 && s.id !== 'sakura')) {
    const [x, z] = focus && s.focusPoint ? s.focusPoint : s.look
    const aimH =
      focus && s.focusH !== undefined
        ? s.focusH
        : s.id === 'memorial'
          ? 6.0
          : (s.lookH ?? 1.8)
    const aim = new V(x, height(x, z) + aimH, z)
    target.lerp(aim, focus ? 1 : 1 - T.MathUtils.smoothstep(near, 3, 20))
  }
  if (optics) lens.aim(target)
  const planView = !!s.isMonkey && overhead
  const normal = focus && !ride && !pin ? (s.framing ?? s.zoom ?? 1) : 1
  const zoom = planView
    ? Math.min(1, camera.aspect * 1.15)
    : optics
      ? lens.zoom
      : 1 + (normal - 1) * (normal < 1 ? 1 : Math.min(1, camera.aspect))
  if (camera.zoom !== zoom) {
    camera.zoom = zoom
    camera.updateProjectionMatrix()
  }
  const wantFar = ride === 'wheel' ? 440 : high ? 420 : 155
  if (camera.far !== wantFar) {
    camera.far = wantFar
    camera.updateProjectionMatrix()
  }
  scene.fog.density = planView
    ? 0.0025
    : ride === 'wheel'
      ? 0.002
      : high
        ? 0.0048
        : 0.0108
  setSceneMood(sunset ? 1 : 0, sunOffset, scene.fog.color, scene.fog.density)
  if (planView) {
    const [mx, mz] = MONKEY_INFO.center
    p.set(mx, LEVELS.monkeyDeck + 58, mz + 4)
    target.set(mx, LEVELS.monkeyDeck, mz)
  }
  if (pin) {
    const [x, z] = pin.xy
    target.set(x, height(x, z) + 1.7, z)
  }
  if (!ride && !overhead && !pin) footstep(phase)
  const car = spinWheel(angle)
  const chair = spinSwing(swingAngle, ride === 'swing' && fast ? 1.45 : 1.0)
  if (ride === 'wheel') {
    p.copy(car.pos)
    target
      .copy(car.pos)
      .addScaledVector(car.lookDir, 40)
      .add(new V(0, -8, 0))
    update()
  } else if (ride === 'swing') {
    p.copy(chair.pos)
    target
      .copy(chair.pos)
      .addScaledVector(chair.tangent, 12)
      .add(new V(0, -1.6, 0))
  }

  camera.position.copy(p)
  camera.lookAt(target)
  camera.rotateOnWorldAxis(new V(0, 1, 0), yaw)
  camera.rotateX(pitch)
  camera.updateMatrixWorld()
  updateScene(time, camera)
  drawRuler(
    camera,
    MONKEY_INFO.center,
    LEVELS.monkeyDeck,
    planView && !immersive,
  )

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

  const centre = planView
    ? new V(MONKEY_INFO.center[0], LEVELS.monkeyDeck, MONKEY_INFO.center[1])
    : p
  if (
    shadowOrigin.distanceTo(centre) > (high ? 1 : 6) ||
    renderer.shadowMap.needsUpdate
  ) {
    shadowOrigin.copy(centre)
    sun.position.copy(centre).add(sunOffset)
    sun.target.position.copy(centre)
    renderer.shadowMap.needsUpdate = true
  }

  if (!ride && !planView && inBlossomArea(p.x, p.z)) {
    petals.visible = true
    fall(time)
    petals.instanceMatrix.needsUpdate = true
  } else petals.visible = false

  renderFrame(scene, camera, high, sunset)
  $('#loading').hidden = true
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
