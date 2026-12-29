// Record deterministic 3D camera paths through the same WebGL scene used by visitors.
// Only the recording server injects the frame driver; it never ships to production.
import { chromium } from 'playwright-core'
import { existsSync } from 'node:fs'
import { createServer } from 'vite'
import { mkdir, writeFile, access } from 'node:fs/promises'
import { resolve } from 'node:path'

const chromePath =
  process.env.CHROME ||
  ['/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p))
if (!chromePath) throw Error('No Chromium/Chrome executable found')

const out = resolve(process.env.FRAMES || '/tmp/yt-film')
const width = Number(process.env.WIDTH || 960)
const fps = Number(process.env.FPS || 5)
const shots = [
  ['east', 2.0],
  ['pond', 2.5],
  ['monkey', 4.5],
  ['sakura', 3.5],
  ['memorial', 2.0],
  ['wheel', 3.5],
  ['tomb', 2.5],
  ['elephant', 2.5],
  ['rhino', 2.5],
]

const inject = `
window.drawSample=(id,part,duration)=>{
  const n=stops.findIndex(s=>s.id===id)
  if(index!==n||part===0) jump(n)
  let s=stops[index],t=part*duration
  time=t+2
  const isSunset=id==='pond'||id==='rhino'
  if(sunset!==isSunset){sunset=isSunset;applyMood()}
  angle=id==='wheel'?(1.45+part*.65):t*.14
  swingAngle=t*1.1
  const p=new V(s.x,0,s.z)
  const target=new V(s.look[0],0,s.look[1])
  if(id==='sakura'){
    distance=s.m+part*5.2
    p.copy(route.getPointAt(distance/length))
    target.copy(route.getPointAt((distance+14)/length))
    target.y=height(target.x,target.z)+2.45
    p.y=height(p.x,p.z)+1.75
  }else if(id==='monkey'){
    const [mx,mz]=MONKEY_INFO.center
    const deck=LEVELS.monkeyDeck
    const a=.45-part*.85
    const r=36-part*10
    p.set(mx+Math.sin(a)*r,deck+42-part*35,mz+Math.cos(a)*r)
    target.set(mx,deck+1.1,mz)
  }else if(id==='wheel'){
    // Unobstructed panoramic climb from the 42 m Ferris Wheel gondola
    const car=spinWheel(angle)
    p.copy(car.pos)
    target.copy(car.pos).addScaledVector(car.lookDir,40).add(new V(0,-8,0))
  }else{
    const vector=p.clone().sub(target)
    const turn=(part-.5)*(id==='rhino'?.32:id==='pond'?.26:.18)
    vector.applyAxisAngle(new V(0,1,0),turn)
    p.copy(target).addScaledVector(vector,1.08-part*.1)
    target.y=height(target.x,target.z)+(id==='memorial'?5.8:(s.lookH??2))
    p.y=height(p.x,p.z)+(id==='tomb'?2.6:id==='elephant'?2.08:id==='memorial'?1.88:1.78)
  }
  const wantFar=id==='wheel'?440:260
  if(camera.far!==wantFar){camera.far=wantFar;camera.updateProjectionMatrix()}
  if(id!=='wheel') spinWheel(angle)
  spinSwing(swingAngle,1)
  camera.position.copy(p);camera.lookAt(target)
  scene.fog.density=id==='wheel'?.0020:id==='monkey'?.003:.0078
  setSceneMood(isSunset?1:0,sunOffset,scene.fog.color,scene.fog.density)
  updateScene(time,camera)
  if(part===0||id==='wheel'||id==='sakura'||id==='pond'){
    const c=id==='monkey'?new V(...MONKEY_INFO.center):p
    sun.position.copy(c).add(sunOffset)
    sun.target.position.copy(c)
    renderer.shadowMap.needsUpdate=true
  }
  petals.visible=id==='sakura'||id==='rhino'
  if(petals.visible){fall(time);petals.instanceMatrix.needsUpdate=true}
  renderer.render(scene,camera)
  return canvas.toDataURL('image/jpeg',.92).split(',')[1]
}
`

const server = await createServer({
  server: { port: 5222, hmr: false, watch: null },
  plugins: [
    {
      name: 'walkthrough-camera',
      enforce: 'pre',
      transform(source, id) {
        if (!id.endsWith('/main.js')) return
        return (
          source.slice(0, source.lastIndexOf('requestAnimationFrame(tick)')) +
          inject
        )
      },
    },
  ],
})
await server.listen()
const browser = await chromium.launch({
  executablePath: chromePath,
  args: [
    '--enable-unsafe-swiftshader',
    '--no-sandbox',
    '--disable-dev-shm-usage',
  ],
})
try {
  const page = await browser.newPage({
    viewport: { width, height: (width * 9) / 16 },
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  page.on('pageerror', console.error)
  await page.goto(server.resolvedUrls.local[0], { timeout: 90000 })
  await page.waitForFunction(() => window.drawSample !== undefined, null, {
    timeout: 90000,
  })
  for (const [id, duration] of shots) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(id)) continue
    await mkdir(out + '/' + id, { recursive: true })
    const count = process.env.PROBE ? 2 : Math.round(duration * fps)
    for (let i = 0; i < count; i++) {
      const dest = out + '/' + id + '/' + String(i).padStart(4, '0') + '.jpg'
      if (
        process.env.RESUME &&
        (await access(dest).then(
          () => true,
          () => false,
        ))
      )
        continue
      const start = Date.now()
      const jpeg = await page.evaluate(
        ([id, t, duration]) => window.drawSample(id, t, duration),
        [id, i / Math.max(1, count - 1), duration],
      )
      await writeFile(dest, Buffer.from(jpeg, 'base64'))
      console.log(id, i, count, Date.now() - start, 'ms')
    }
  }
} finally {
  await browser.close()
  await server.close()
}
