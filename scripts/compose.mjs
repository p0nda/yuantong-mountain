// Assemble the WebGL frame sequences and a 1:1 OSM + DEM map intro card into a 720p MP4.
// Requires FFmpeg (minterpolate, libx264), Chrome/Chromium, and Noto CJK fonts.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { CatmullRomCurve3, Vector3 } from 'three'
import { circuit } from '../park.js'
import { landmarks } from '../landmarks.js'
import { MONKEY_HILL, PATHS } from '../park-data.js'
import { mapSvg } from '../guide.js'

const chromePath =
  process.env.CHROME ||
  ['/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p))
if (!chromePath) throw Error('No Chromium/Chrome executable found')

const out = resolve(process.env.FRAMES || '/tmp/yt-film')
const sourceFps = Number(process.env.FPS || 5),
  fps = 25
const clips = [
  ['east', 2.0, '东门（正门）', 'OSM 实测正门牌坊与青石铺装（春日晴空 / 西山天际线）'],
  ['pond', 2.5, '水禽池 · 黄昏光影', '动态波纹水色着色器 · 芦苇小岛与曲颈天鹅（可切换春日/黄昏）'],
  [
    'monkey',
    4.5,
    '猴山 · 双轮廓实测',
    `挡墙 ${MONKEY_HILL.metrics.wallLen}×${MONKEY_HILL.metrics.wallWid} m · 岩体 ${MONKEY_HILL.metrics.rockLen}×${MONKEY_HILL.metrics.rockWid} m · 坡顶青瓦周边建筑`,
  ],
  ['sakura', 3.5, '圆通花潮 · 樱花大道', '青石板林荫步道叠加 200×100 m 赏花带与动态落樱'],
  ['memorial', 2.0, '抗战阵亡将士纪念碑', '四面垂直碑刻金字 · 灰缝砌体方尖碑与石栏台基'],
  ['wheel', 3.5, '42 米高空游览车', 'OSM 实测高度 42 m / 容量 112 人 · 朝外无遮挡全景视角'],
  ['tomb', 2.5, '唐继尧墓', 'OSM 实测直径 20.2 m 青石砌体圆丘 · 四道石箍与碑亭'],
  ['elephant', 2.5, '亚洲象馆', 'OSM 实测主展区 3,237 ㎡ · 云南三开间象舍与石砌水池'],
  ['rhino', 2.5, '犀牛馆 · 暮色收尾', 'OSM 实测 1,316 ㎡ 仿木护栏展区 · 黄昏实景卧犀与樱林'],
]
const intro = 5,
  seconds = intro + clips.reduce((sum, c) => sum + c[1], 0)

const route = new CatmullRomCurve3(
  circuit.map(([x, z]) => new Vector3(x, 0, z)),
  true,
  'centripetal',
  0.35,
)
route.arcLengthDivisions = 6000
const visual = mapSvg(route)

mkdirSync(out, { recursive: true })
mkdirSync('previews', { recursive: true })
const browser = await chromium.launch({
  executablePath: chromePath,
  args: ['--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
async function layer(name, body) {
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
 *{margin:0;box-sizing:border-box}body{font-family:'Noto Sans CJK SC',sans-serif;color:#fffaf0}
 .intro{display:flex;background:#103d35;width:1280px;height:720px;align-items:center;padding:0 52px;gap:28px}
 .key{width:380px} .plan{width:768px;border-radius:14px;overflow:hidden;background:#e7efe5;box-shadow:0 12px 32px #071b1688}
 svg{display:block;width:100%}
 h1,h2{font-family:'Noto Serif CJK SC',serif;font-weight:700}
 h1{font-size:74px;letter-spacing:8px;margin:8px 0 28px}
 b{color:#edc494;letter-spacing:3.5px;font-size:16px}p{font-size:21px;line-height:1.85}
 .key small{display:block;margin-top:26px;color:#c8dbd0;line-height:1.95;font-size:15px}
 .lower{position:absolute;inset:auto 0 0;padding:110px 56px 42px;background:linear-gradient(#0d211900,#0d2119d4)}
 h2{font-size:40px;letter-spacing:3px;line-height:1.45}
 .lower p{font-size:19px;letter-spacing:0.8px}
 .num{position:absolute;right:52px;bottom:48px;font-size:17px;letter-spacing:2px;opacity:.92}
 </style>${body}`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: out + '/' + name + '.png',
    omitBackground: true,
  })
}
try {
  await layer(
    'map',
    `<div class="intro"><section class="key"><b>昆明动物园　/　1:1 实测校准</b><h1>圆通山</h1>
 <p>OSM 园界 · ${PATHS.length} 条步道<br>DEM 地形 1896–1930 m<br>${landmarks.length} 处校正历史点位</p>
 <small>猴山双轮廓已放回园内（833 ㎡ / 485 ㎡）<br>GCJ-02→WGS-84 残差 1.75 m<br>© OpenStreetMap contributors · ODbL 1.0</small></section>
 <section class="plan">${visual}</section></div>`,
  )
  // Also refresh clean static previews/map.png for README.md
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>*{margin:0}body{background:#e7efe5;width:1040px;height:700px;overflow:hidden}svg{display:block;width:1040px;height:700px}</style>${visual}`)
  await page.setViewportSize({ width: 1040, height: 700 })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'previews/map.png' })
  await page.setViewportSize({ width: 1280, height: 720 })
  for (const [i, [id, , title, caption]] of clips.entries()) {
    await layer(
      id,
      `<div class="lower"><h2>${title}</h2><p>${caption}</p><div class="num">圆通山　/　0${i + 1}</div></div>`,
    )
  }
} finally {
  await browser.close()
}
if (process.env.CARDS_ONLY) process.exit()

const ff = (...args) =>
  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-filter_complex_threads', '1', ...args],
    { stdio: 'inherit' },
  )
const names = ['map', ...clips.map((c) => c[0])]
const flags = [
  '-vcodec',
  'libx264',
  '-threads',
  '2',
  '-preset',
  'veryfast',
  '-crf',
  '22',
  '-pix_fmt',
  'yuv420p',
]
ff(
  '-loop',
  '1',
  '-framerate',
  String(fps),
  '-i',
  out + '/map.png',
  '-t',
  String(intro),
  '-vf',
  'format=rgba,fade=t=in:d=0.35,fade=t=out:st=4.72:d=0.28,scale=out_range=full:out_color_matrix=bt601,format=yuv420p,setsar=1,setparams=range=full:colorspace=bt470bg',
  ...flags,
  '-color_range',
  'pc',
  '-colorspace',
  'bt470bg',
  out + '/map.mp4',
)
for (const [id, d] of clips) {
  const count = Math.round(d * sourceFps)
  const last = out + '/' + id + '/' + String(count - 1).padStart(4, '0') + '.jpg'
  if (!existsSync(last)) throw Error('Missing ' + last)
  const motion =
    sourceFps < fps
      ? `tpad=stop_mode=clone:stop_duration=0.6,minterpolate=fps=${fps}:mi_mode=mci:me=epzs:search_param=12:scd=none`
      : 'fps=' + fps
  console.log('Encoding', id)
  ff(
    '-framerate',
    String(sourceFps),
    '-i',
    out + '/' + id + '/%04d.jpg',
    '-i',
    out + '/' + id + '.png',
    '-filter_complex',
    `[0:v]format=yuv420p,${motion},scale=1280:720:flags=lanczos[frames];[frames][1:v]overlay=0:0,fade=t=in:d=0.2,fade=t=out:st=${d - 0.2}:d=0.2`,
    '-frames:v',
    String(Math.round(fps * d)),
    ...flags,
    out + '/' + id + '.mp4',
  )
}
await writeFile(
  out + '/film.txt',
  names.map((n) => "file '" + n + ".mp4'").join('\n'),
)
ff(
  '-f',
  'concat',
  '-safe',
  '0',
  '-i',
  out + '/film.txt',
  '-i',
  'public/forest/ambience.mp3',
  '-t',
  String(seconds),
  '-map',
  '0:v',
  '-map',
  '1:a',
  '-c:v',
  'copy',
  '-c:a',
  'aac',
  '-b:a',
  '96k',
  '-af',
  `volume=4.0,afade=in:d=1.2,afade=out:st=${seconds - 2}:d=2`,
  '-movflags',
  '+faststart',
  'previews/yuantong-tour.mp4',
)
console.log(`Composed previews/yuantong-tour.mp4 (${seconds}s, 1280x720, ${fps}fps)`)
