import { Vector3, MathUtils } from 'three'

// Use each model's local height and transform. This also accounts for the
// juvenile scale, the tower perch and the rotated local axes of Monkey Hill.
export function binoculars(scene, root) {
  const groups = new Map()
  scene.traverse((obj) => {
    const subject = obj.userData.subject
    if (!subject) return
    const { stop, center, zoom, order = 0 } = subject
    const list = groups.get(stop) ?? []
    list.push({ obj, center, zoom, order })
    groups.set(stop, list)
  })
  for (const list of groups.values()) list.sort((a, b) => a.order - b.order)
  const controls = root.querySelector('#lens')
  const next = root.querySelector('#subject')
  const magnification = root.querySelector('#magnification')
  const plus = root.querySelector('#zoom-in')
  const minus = root.querySelector('#zoom-out')
  let list = [],
    i = 0,
    zoom = 1
  function setZoom(value) {
    zoom = MathUtils.clamp(Math.round(value * 10) / 10, 1, 14)
    magnification.textContent = zoom.toFixed(1) + '×'
    plus.disabled = zoom === 14
    minus.disabled = zoom === 1
  }
  function change(factor) {
    setZoom(zoom * factor)
  }
  plus.onclick = () => change(1.25)
  minus.onclick = () => change(0.8)
  function select(n) {
    i = n % list.length
    next.hidden = list.length === 1
    next.textContent = '换一只 ' + (i + 1) + '/' + list.length
    setZoom(list[i].zoom)
  }
  return {
    available: (id) => groups.has(id),
    open(id) {
      list = groups.get(id)
      select(0)
    },
    show(visible) {
      controls.hidden = !visible
    },
    cycle() {
      select(i + 1)
    },
    change,
    get zoom() {
      return zoom
    },
    aim(target) {
      const { obj, center } = list[i]
      target.copy(obj.localToWorld(new Vector3(0, center, 0)))
    },
  }
}
