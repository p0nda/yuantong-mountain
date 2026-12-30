// Source keys = 五华区2.xlsx row numbers (GCJ-02, Sept 2022).
// Converted to WGS-84 via exact iterative inverse GCJ-02 transform to match OSM.
// See research/README.md for datum verification (1.75 m residual vs OSM memorial).
import { ORIGIN } from './park-data.js'

export const origin = ORIGIN

export function local(lon, lat) {
  return [
    (lon - origin[0]) * 111320 * Math.cos((origin[1] * Math.PI) / 180),
    (origin[1] - lat) * 110775,
  ]
}

function transformLat(x, y) {
  let ret =
    -100.0 +
    2.0 * x +
    3.0 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x))
  ret +=
    ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) *
      2.0) /
    3.0
  ret +=
    ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) *
      2.0) /
    3.0
  ret +=
    ((160.0 * Math.sin((y / 12.0) * Math.PI) +
      320.0 * Math.sin((y * Math.PI) / 30.0)) *
      2.0) /
    3.0
  return ret
}

function transformLon(x, y) {
  let ret =
    300.0 +
    x +
    2.0 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x))
  ret +=
    ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) *
      2.0) /
    3.0
  ret +=
    ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) *
      2.0) /
    3.0
  ret +=
    ((150.0 * Math.sin((x / 12.0) * Math.PI) +
      300.0 * Math.sin((x / 30.0) * Math.PI)) *
      2.0) /
    3.0
  return ret
}

function wgs84ToGcj02(lon, lat) {
  const a = 6378245.0
  const ee = 0.006693421622965943
  let dlat = transformLat(lon - 105.0, lat - 35.0)
  let dlon = transformLon(lon - 105.0, lat - 35.0)
  const radlat = (lat / 180.0) * Math.PI
  let magic = Math.sin(radlat)
  magic = 1 - ee * magic * magic
  const sqrtmagic = Math.sqrt(magic)
  dlat =
    (dlat * 180.0) / (((a * (1 - ee)) / (magic * sqrtmagic)) * Math.PI)
  dlon = (dlon * 180.0) / ((a / sqrtmagic) * Math.cos(radlat) * Math.PI)
  return [lon + dlon, lat + dlat]
}

export function gcj02ToWgs84(lon, lat) {
  let wlon = lon,
    wlat = lat
  for (let i = 0; i < 10; i++) {
    const [glon, glat] = wgs84ToGcj02(wlon, wlat)
    wlon += lon - glon
    wlat += lat - glat
  }
  return [wlon, wlat]
}

export const landmarks = [
  [340, '激光碰碰车', 102.712785, 25.053392],
  [341, '旋转天鹅', 102.71256, 25.053541],
  [359, '小火车', 102.712848, 25.053277],
  [366, '喷球车', 102.71308, 25.053209],
  [369, '犀牛馆', 102.710779, 25.054347],
  [372, '盘羊', 102.709761, 25.055304],
  [373, '螺峰阁', 102.710634, 25.053235],
  [374, '滇西抗战(阵亡将士纪念牌遗址)', 102.71155, 25.053143],
  [375, '蛇园', 102.713955, 25.05305],
  [376, '圆通花潮', 102.711651, 25.053734],
  [377, '鹦鹉乐园', 102.709356, 25.05426],
  [378, '猛兽区', 102.709491, 25.054717],
  [379, '音乐船', 102.713217, 25.053341],
  [380, '陆军第八军滇西战役阵亡将士纪念碑', 102.71128, 25.053341],
  [381, '耳廓狐', 102.713819, 25.052683],
  [382, '鹤鸣园', 102.713379, 25.0519],
  [383, '休息设施', 102.714157, 25.051445],
  [384, '聂耳亭', 102.711229, 25.05278],
  [385, '明朝城墙残段', 102.714323, 25.052508],
  [386, '嘉年华乐园', 102.70953, 25.05378],
  [387, '缅甸战役中国阵亡将士碑', 102.710652, 25.053448],
  [389, '长臂猿馆', 102.713964, 25.052101],
  [390, '非洲鸵鸟', 102.709359, 25.054261],
  [391, '咏琴', 102.712614, 25.052337],
  [392, '秀麟苑欢乐动物世界', 102.71328, 25.051867],
  [714, '亚洲象', 102.70682, 25.054691],
  [717, '斑马', 102.708236, 25.055519],
  [718, '大象馆', 102.706855, 25.054727],
  [720, '白虎', 102.70864, 25.05506],
  [721, '非洲狮', 102.708528, 25.054872],
  [722, '麋鹿', 102.708924, 25.055499],
  [724, '鸟园', 102.708159, 25.052986],
  [725, '鸸鹋', 102.708717, 25.055461],
  [726, '亚洲象馆', 102.707555, 25.054904],
  [727, '黇鹿', 102.708266, 25.055546],
  [750, '会泽亭', 102.705923, 25.053361],
  [751, '高空观览车', 102.708348, 25.053483],
  [752, '客座区', 102.707995, 25.055156],
  [756, '印度黑羚', 102.708311, 25.055537],
  [757, '绯胸鹦鹉', 102.708123, 25.053215],
  [759, '蓝黄金刚鹦鹉', 102.708267, 25.053214],
  [837, '唐继尧墓', 102.707496, 25.053629],
  [842, '飓风飞椅', 102.708447, 25.053867],
  [845, '弹跳机', 102.707547, 25.054301],
  [846, '牡丹鹦鹉', 102.708159, 25.053207],
].map(([row, name, gcjLon, gcjLat]) => {
  const [lon, lat] = gcj02ToWgs84(gcjLon, gcjLat)
  return { row, name, gcj: [gcjLon, gcjLat], lon, lat, xy: local(lon, lat) }
})

export function anchor(row) {
  const point = landmarks.find((p) => p.row === row)
  if (!point) throw Error('Missing site ' + row)
  return point.xy
}
