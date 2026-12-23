import { anchor, secondary, local } from './landmarks.js'
export { origin } from './landmarks.js'
// x,z are the observer on the proposed walk. look is a separate, fixed site.
// Anchor offsets are measured in metres (east and south), not display pixels.
function site(id, name, category, row, dx, dz, via) {
  const look = anchor(row)
  return {
    id,
    name,
    category,
    row,
    look,
    x: look[0] + dx,
    z: look[1] + dz,
    via,
    reference: true,
  }
}
const north = secondary(102.7089987, 25.0581873)
const arch = secondary(102.7091894, 25.0559188)
export const walkStops = [
  site('sakura', '圆通花潮', '赏花', 376, -18, -2, [[13, -115]]),
  {
    id: 'crabapple',
    name: '海棠林',
    category: '赏花',
    x: 43,
    z: -107,
    look: [67, -103],
    via: [
      [90, -121],
      [145, -95],
      [193, -51],
      [225, -16],
      [246, 48],
      [265, 117],
    ],
  },
  {
    id: 'east',
    name: '东门一带',
    category: '入口',
    x: 249,
    z: 175,
    look: local(102.714218, 25.050682),
    via: [
      [218, 138],
      [192, 97],
      [142, 57],
      [108, 23],
      [52, -12],
      [2, -26],
    ],
  },
  site('memorial', '抗战纪念碑', '纪念地', 380, 7, 15, [[-54, -34]]),
  {
    id: 'hill',
    name: '圆通山石牌坊',
    category: '文物',
    x: arch[0] + 21,
    z: arch[1] + 2,
    look: arch,
    via: [
      arch,
      [-138, -34],
      [-182, -72],
      [-238, -100],
      [-278, -110],
      [-319, -118],
      [-352, -103],
    ],
  },
  site('wheel', '高空观览车', '模拟乘坐', 751, -25, 12, [
    [-395, -70],
    [-465, -62],
    [-540, -82],
    [-566, -114],
    [-525, -169],
  ]),
  site('elephant', '大象馆', '动物', 718, -3, 15, [
    [-447, -217],
    [-423, -254],
    [-387, -291],
    [-348, -335],
    [-261, -332],
    [-169, -307],
  ]),
  {
    id: 'gate',
    name: '北门候选点',
    category: '待核入口',
    x: north[0] - 22,
    z: north[1] - 7,
    look: north,
    via: [north, [-94, -237]],
  },
  site('rhino', '犀牛馆', '动物', 369, 7, 0, [
    [-73, -148],
    [-52, -123],
  ]),
]
export const circuit = walkStops.flatMap((s) => [[s.x, s.z], ...s.via])
// Separate coordinate space for the study. Never used for geolocation or routing.
export const study = {
  id: 'monkey',
  name: '猴山 · 比例研究',
  category: '位置与尺寸待核',
  isolated: true,
  x: 430,
  z: 339,
  look: [430, 310],
}
export const stops = [...walkStops, study]
export function height(x, z) {
  if (x > 350 && z > 230) return 0
  // No surveyed DEM. This is a visual slope only.
  return (
    3 +
    20 * Math.exp(-((x + 145) ** 2 / 184000 + (z + 114) ** 2 / 53000)) +
    1.1 * Math.sin(x * 0.028) * Math.cos(z * 0.034)
  )
}
