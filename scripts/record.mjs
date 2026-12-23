// Record deterministic camera paths through the same WebGL scene used by visitors.
// Only the recording server installs the frame driver; it never ships to browsers.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile, access } from 'node:fs/promises'
import { resolve } from 'node:path'

const out = resolve(process.env.FRAMES || '/tmp/yt-film')
const width = Number(process.env.WIDTH || 960)
const fps = Number(process.env.FPS || 5)
const shots = [
  ['sakura', 4],
  ['hill', 3],
  ['elephant', 3],
  ['wheel', 3],
  ['rhino', 3],
  ['monkey', 5],
]
const inject = `
window.drawSample=(id,part,duration)=>{
  const n=stops.findIndex(s=>s.id===id)
  if(index!==n||part===0) jump(n)
  let s=stops[index],t=part*duration
  time=t+2
  angle=t*.14
  const p=new V(s.x,0,s.z)
  const target=new V(s.look[0],0,s.look[1])
  if(id==='sakura'){
    distance=s.m+part*3.7
    p.copy(route.getPointAt(distance/length))
    target.copy(route.getPointAt((distance+11)/length))
    target.y=height(target.x,target.z)+2.47
  }else if(id==='monkey'){
    const a=.35-part*.59
    p.set(target.x+Math.sin(a)*28,14-10*part,target.z+Math.cos(a)*28)
    target.y=1.8
  }else{
    const vector=p.clone().sub(target)
    const turn=(part-.5)*(id==='rhino'?.42:.22)
    vector.applyAxisAngle(new V(0,1,0),turn)
    p.copy(target).addScaledVector(vector,1.06-part*(id==='hill'?.23:.08))
    target.y=height(target.x,target.z)+({hill:3.55,elephant:1.55,wheel:12.75,rhino:.74}[id]||2)
  }
  if(id!=='monkey')p.y=height(p.x,p.z)+(id==='wheel'?2.8:1.75)
  spinWheel(angle)
  camera.position.copy(p);camera.lookAt(target);updateScene(time,camera)
  if(part===0){
    sun.position.copy(p).add(new V(34,54,-22))
    sun.target.position.copy(p)
    renderer.shadowMap.needsUpdate=true
  }
  petals.visible=id==='sakura'
  if(petals.visible){fall(time);petals.instanceMatrix.needsUpdate=true}
  renderer.render(scene,camera)
  return canvas.toDataURL('image/jpeg',.93).split(',')[1]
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
  executablePath: process.env.CHROME || '/usr/bin/chromium',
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
    const count = process.env.PROBE ? 2 : duration * fps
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
        [id, i / (count - 1), duration],
      )
      await writeFile(dest, Buffer.from(jpeg, 'base64'))
      console.log(id, i, count, Date.now() - start)
    }
  }
} finally {
  await browser.close()
  await server.close()
}
