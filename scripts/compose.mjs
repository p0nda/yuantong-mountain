// Assemble the WebGL frame sequences and a 1:1 OSM + DEM map intro card into a 720p MP4.
// Requires FFmpeg (minterpolate, libx264), Chrome/Chromium, and Noto CJK fonts.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { CatmullRomCurve3, Vector3 } from 'three'
import { circuit, walkStops } from '../park.js'
import { landmarks } from '../landmarks.js'
import { PATHS } from '../park-data.js'
import { mapSvg } from '../guide.js'

import {
  clips,
  sourceFPS as sourceFps,
  frameDir,
  movie,
  partial,
  probe,
} from './shots.mjs'

if (probe) process.exit()

const chromePath =
  process.env.CHROME ||
  ['/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p))
if (!chromePath) throw Error('No Chromium/Chrome executable found')

const out = resolve(frameDir)
const fps = 25
const intro = 4,
  seconds =
    intro + clips.reduce((sum, c) => sum + Math.round(c[1] * fps), 0) / fps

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
    `<div class="intro"><section class="key"><b>昆明动物园　/　春日动物志</b><h1>圆通山</h1>
 <p>${walkStops.length} 个观察点 · ${PATHS.length} 段道路<br>地图与高程数据按米建模<br>${landmarks.length} 处校正历史点位</p>
 <small>影像为三维模拟 · 动物分布为示意<br>地形参考 AWS Terrarium<br>© OpenStreetMap contributors · ODbL 1.0</small></section>
 <section class="plan">${visual}</section></div>`,
  )
  if (!partial) {
    // Also refresh clean static previews/map.png for README.md
    await page.setContent(
      `<!doctype html><meta charset="utf-8"><style>*{margin:0}body{background:#e7efe5;width:1040px;height:700px;overflow:hidden}svg{display:block;width:1040px;height:700px}</style>${visual}`,
    )
    await page.setViewportSize({ width: 1040, height: 700 })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'previews/map.png' })
    await page.setViewportSize({ width: 1280, height: 720 })
  }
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
  'format=rgba,fade=t=in:d=0.35,fade=t=out:st=3.72:d=0.28,scale=out_range=full:out_color_matrix=bt601,format=yuv420p,setsar=1,setparams=range=full:colorspace=bt470bg',
  ...flags,
  '-color_range',
  'pc',
  '-colorspace',
  'bt470bg',
  out + '/map.mp4',
)
for (const [id, d] of clips) {
  const count = Math.round(d * sourceFps)
  const last =
    out + '/' + id + '/' + String(count - 1).padStart(4, '0') + '.jpg'
  if (process.env.WAIT)
    while (!existsSync(last)) await new Promise((r) => setTimeout(r, 2500))
  if (!existsSync(last)) throw Error('Missing ' + last)
  if (process.env.RESUME && existsSync(out + '/' + id + '.mp4')) continue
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
    `[0:v]trim=end_frame=${count},format=yuv420p,${motion},scale=1280:720:flags=lanczos[frames];[frames][1:v]overlay=0:0,fade=t=in:d=0.2,fade=t=out:st=${d - 0.2}:d=0.2`,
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
  movie,
)
console.log(`Composed ${movie} (${seconds}s, 1280x720, ${fps}fps)`)
