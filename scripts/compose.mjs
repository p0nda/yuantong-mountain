// Assemble the WebGL frame sequences and a plan view derived from park.js.
// Requires FFmpeg (minterpolate, libx264), Chromium and a Chinese font.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { CatmullRomCurve3, Vector3 } from 'three'
import { circuit } from '../park.js'
import { landmarks, anchor } from '../landmarks.js'
import { mapSvg } from '../guide.js'
const out = resolve(process.env.FRAMES || '/tmp/yt-film')
const sourceFps = Number(process.env.FPS || 5),
  fps = 25
const clips = [
  ['sakura', 4, '圆通花潮', '历史点位  ·  樱花步道为推定路线'],
  ['hill', 3, '圆通山石牌坊', '相对位置推算  ·  建筑形制待核'],
  ['elephant', 3, '大象馆', '历史点位  ·  距犀牛馆直线约 398 米'],
  ['wheel', 3, '高空观览车', '历史点位  ·  设施外观为模拟'],
  ['rhino', 3, '犀牛馆', '历史点位  ·  展区范围待核'],
  ['monkey', 5, '猴山比例研究', '独立模型  ·  岛径 36 米、沟宽 4 米均为假设'],
]
const intro = 5,
  seconds = intro + clips.reduce((sum, c) => sum + c[1], 0)
const route = new CatmullRomCurve3(
  circuit.map(([x, z]) => new Vector3(x, 0, z)),
  true,
)
route.arcLengthDivisions = 5000
const width = Math.round(
  Math.max(...landmarks.map((p) => p.xy[0])) -
    Math.min(...landmarks.map((p) => p.xy[0])),
)
const labels = [
  [718, '大象馆', -19, -42],
  [369, '犀牛馆', -9, -42],
  [751, '高空观览车', -85, 51],
  [376, '圆通花潮', 57, -32],
  [380, '抗战纪念碑', 15, 117],
]
const visual = mapSvg(route)
  .replace(/<g data-stop=[\s\S]*?<\/g>/g, '')
  .replace(
    '</svg>',
    labels
      .map(([row, label, dx, dz]) => {
        const [x, z] = anchor(row)
        return `<g transform="translate(${x} ${z})"><path d="M0 0 L ${dx} ${dz}" stroke="#9a5042" stroke-width="2"/><circle r="10" fill="#bc604e" stroke="#fff" stroke-width="3"/><text x="${dx}" y="${dz - 7}" text-anchor="middle" font-size="25" fill="#183e36" stroke="#eef3ea" stroke-width="8" paint-order="stroke">${label}</text></g>`
      })
      .join('') + '</svg>',
  )
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
async function layer(name, body) {
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
 *{margin:0;box-sizing:border-box}body{font-family:'Noto Sans CJK SC',sans-serif;color:#fffaf0}
 .intro{display:flex;background:#103d35;width:1280px;height:720px;align-items:center;padding:0 56px}
 .key{width:390px} .plan{width:778px;border-radius:12px;overflow:hidden;background:#eef3ea}
 svg{display:block;width:100%}
 h1,h2{font-family:'Noto Serif CJK SC',serif;font-weight:700}
 h1{font-size:80px;letter-spacing:10px;margin:8px 0 40px}
 b{color:#edc494;letter-spacing:4px;font-size:17px}p{font-size:23px;line-height:1.85}
 .key small{display:block;margin-top:34px;color:#c8dbd0;line-height:1.9;font-size:17px}
 .lower{position:absolute;inset:auto 0 0;padding:115px 58px 46px;background:linear-gradient(#0d211900,#0d2119cd)}
 h2{font-size:43px;letter-spacing:4px;line-height:1.5}
 .lower p{font-size:20px;letter-spacing:1px}
 .num{position:absolute;right:54px;bottom:53px;font-size:18px;letter-spacing:2px}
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
    `<div class="intro"><section class="key"><b>昆明动物园　/　空间校准</b><h1>圆通山</h1>
 <p>${landmarks.length} 处历史设施点<br>东西跨度约 ${width} 米</p>
 <small>点位资料　2022 年<br>虚线为模拟游线，路线未实测<br>猴山位置待核，单独展示</small></section>
 <section class="plan">${visual}</section></div>`,
  )
  for (const [i, [id, , title, caption]] of clips.entries()) {
    await layer(
      id,
      `<div class="lower"><h2>${title}</h2><p>${caption}</p><div class="num">圆通山　/　0${i + 1}　</div></div>`,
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
  '20',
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
  // Match the JPEG sequences so a decoder need not change color range at 5 s.
  'format=rgba,fade=t=in:d=0.35,fade=t=out:st=4.72:d=0.28,scale=out_range=full:out_color_matrix=bt601,format=yuv420p,setsar=1,setparams=range=full:colorspace=bt470bg',
  ...flags,
  '-color_range',
  'pc',
  '-colorspace',
  'bt470bg',
  out + '/map.mp4',
)
for (const [id, d] of clips) {
  if (process.env.RESUME && existsSync(out + '/' + id + '.mp4')) continue
  const last =
    out + '/' + id + '/' + String(d * sourceFps - 1).padStart(4, '0') + '.jpg'
  if (process.env.WAIT)
    while (!existsSync(last)) await new Promise((r) => setTimeout(r, 3000))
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
    String(fps * d),
    ...flags,
    out + '/' + id + '.mp4',
  )
}
await writeFile(
  out + '/film.txt',
  names.map((n) => "file '" + n + ".mp4'").join('\n'),
)
mkdirSync('previews', { recursive: true })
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
  `volume=4.4,afade=in:d=1.2,afade=out:st=${seconds - 2}:d=2`,
  '-movflags',
  '+faststart',
  'previews/yuantong-tour.mp4',
)
