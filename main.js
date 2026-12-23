import * as T from 'three'
import { mapSvg,measurements } from './guide.js'
import { stops, walkStops, circuit, height } from './park.js'
import { build } from './scenery.js'
const $ = (s) => document.querySelector(s),
  canvas = $('#view'),
  dialog = $('#map')
const V = T.Vector3
let renderer
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: false })
} catch {
  $('#loading').firstChild.textContent = '设备无法启动 WebGL 2，请切换到'
  throw Error('WebGL 2 unavailable')
}
renderer.toneMapping=T.NeutralToneMapping
renderer.toneMappingExposure=1.24
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(60, 1, 0.065, 850)
scene.background = new T.Color(0xb5e3f2)
scene.fog = new T.FogExp2(0xe5e9e6, 0.009)
const shadowOrigin = new V(1e4,1e4,1e4)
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
sun.shadow.mapSize.set(2048,2048)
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
  renderer.shadowMap.autoUpdate=high
  renderer.shadowMap.needsUpdate=true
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
const ready=new Promise(resolve=>{T.DefaultLoadingManager.onLoad=resolve})
const {spinWheel,update:updateScene}=build(scene,route)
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
chart.innerHTML=mapSvg(route)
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
  distance = s.m??0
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
  if(!s.isolated)chart.querySelector('[data-stop="'+i+'"]').onclick=b.onclick
  else b.textContent='猴山 · 独立研究'
  list.append(b)
})
function update() {
  $('i').style.width = (100 * distance) / length + '%'
  const display = [index, ride, Math.abs(distance - stops[index].m) > 14].join()
  if (display === lastDisplay) return
  lastDisplay = display
  const s = stops[index]
  $('#track').hidden=!!s.isolated
  $('#play').hidden=!!s.isolated
  $('#kind').textContent = s.isolated?'无实测位置 · 假设尺寸':ride
    ? '高空观景　/　摩天轮'
    : '0' +
      (index + 1) +
      '　/　' +
      s.category +
      (s.reference ? ' · 历史点位' : ' · 推定')
  $('#name').textContent = ride ? '乘坐中' : s.name
  $('#ride').hidden = s.id !== 'wheel' || Math.abs(distance - s.m) > 14
  $('#ride').textContent = ride ? '下车' : '乘坐摩天轮'
  $('#speed').hidden = !ride
  $('nav').hidden = ride
  $('nav').style.display = ride ? 'none' : 'inline-flex'
  $('#help').textContent = s.isolated?'岛径 36 m 与沟宽 4 m 均为假设 · 拖动可环视':ride
    ? '左右拖动环顾　·　按 Esc 下车'
    : '上下拖动或滚轮前行　·　左右拖动环顾'
  Array.from(list.children).forEach((b, i) =>
    b.classList.toggle('active', index === i),
  )
}
$('#guide').onclick = () => {
  play(false)
  keys.clear()
  const p = route.getPointAt(distance / length)
  $('#dot').setAttribute('visibility',stops[index].isolated?'hidden':'visible')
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
  if (immersive || ride || stops[index].isolated)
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
  if (auto) move(dt * 7)
  if (keys.has('ArrowUp')) move(dt * 5)
  if (keys.has('ArrowDown')) move(-dt * 5)
  yaw += dt * 1.7 * (keys.has('ArrowLeft') - keys.has('ArrowRight'))
  angle += dt * (ride ? (fast ? 0.46 : 0.23) : 0.12)

  const s = stops[index],
    p = route.getPointAt(distance / length)
  if(s.isolated)p.set(s.x,3.6,s.z)
  else p.y = height(p.x, p.z) + 1.71
  const target = route.getPointAt(((distance + 9) % length) / length)
  target.y = height(target.x, target.z) + 1.73
  const near = Math.min(
    Math.abs(distance - (s.m??0)),
    length - Math.abs(distance - (s.m??0)),
  )
  if (focus || (auto && near < 18 && !['sakura', 'crabapple'].includes(s.id))) {
    const [x,z]=s.look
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
  const car=spinWheel(angle)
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
  updateScene(time,camera)
  if (shadowOrigin.distanceTo(p)> (high?1:5)||renderer.shadowMap.needsUpdate){
    shadowOrigin.copy(p)
    sun.position.copy(p).add(new V(34,54,-22))
    sun.target.position.copy(p)
    renderer.shadowMap.needsUpdate=true
  }
  if (!ride && !s.isolated && (distance < 100||distance>length-58)) {
    petals.visible = true
    fall(time)
    petals.instanceMatrix.needsUpdate = true
  } else petals.visible = false
  renderer.render(scene, camera)
  $('#loading').hidden = true
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
