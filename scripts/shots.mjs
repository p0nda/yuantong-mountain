// One timeline keeps WebGL sampling, title cards and frame counts in sync.
const timeline = [
  ['east', 2.5, '东门广场', '从临街门楼出发，沿步道走向检票处'],
  ['sakura', 2.5, '圆通花潮', '云南樱花与垂丝海棠'],
  ['monkey', 4, '猴山', '挡墙内约 833 平方米　·　山石与攀爬设施参照实拍建模'],
  ['macaques', 2.5, '猕猴', '从观景台望向红褐色岩壁'],
  ['elephant', 3, '亚洲象', '成年象与幼象　·　象舍彩绘参照园内照片'],
  ['lion', 2, '非洲狮', '沿北侧步道观察猛兽展区'],
  ['tiger', 2.5, '白虎', '通过望远镜观察斑纹和呼吸'],
  ['rhino', 2.5, '犀牛', '石坡下休息的犀牛'],
  ['giraffe', 3, '长颈鹿馆', '日落时分　·　沿围栏向林间眺望'],
]
// Extra camera studies can be recorded separately from the main tour.
const studies = [
  ['hill', 3, '圆通山石牌坊', '西牌坊 · 四柱三间石坊'],
  ['tomb', 3, '唐继尧墓', '柱廊及弧形栏板参照 2024 年实拍建模'],
]
const allShots = [...timeline, ...studies]
// Select the same subset in both stages. Never replace the full tour with
// a partial render or let the two-frame preview cache stand in for a film.
const selection = new Set(
  (process.env.ONLY || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
)
for (const id of selection) {
  if (!allShots.some(([key]) => key === id)) throw Error('Unknown shot ' + id)
}
export const clips = selection.size
  ? allShots.filter(([id]) => selection.has(id))
  : timeline
export const partial =
  clips.length !== timeline.length ||
  clips.some((clip, i) => timeline[i] !== clip)
export const probe = Boolean(process.env.PROBE)
export const sourceFPS = Number(process.env.FPS || 4)
if (!Number.isInteger(sourceFPS) || sourceFPS < 1)
  throw Error('FPS must be a positive integer')
export const width = Number(process.env.WIDTH || 896)
if (!Number.isInteger(width) || width <= 0 || width % 16)
  throw Error('WIDTH must be a positive multiple of 16')
const name = partial ? clips.map(([id]) => id).join('-') : 'tour'
export const frameDir =
  process.env.FRAMES ||
  `node_modules/.cache/yuantong-film-v4/${name}-${width}-${probe ? 'probe' : sourceFPS}`
export const movie = `previews/yuantong-${name}.mp4`
