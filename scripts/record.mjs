// Record deterministic 3D camera paths through the same WebGL scene used by visitors.
// Only the recording server injects the frame driver; it never ships to production.
import { chromium } from 'playwright-core'
import { existsSync } from 'node:fs'
import { createServer } from 'vite'
import { mkdir, writeFile, access } from 'node:fs/promises'
import { resolve } from 'node:path'

import {
  clips as shots,
  sourceFPS as fps,
  frameDir,
  width,
  probe,
} from './shots.mjs'

const chromePath =
  process.env.CHROME ||
  ['/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p))
if (!chromePath) throw Error('No Chromium/Chrome executable found')

const out = resolve(frameDir)
console.log('Frame directory:', out)

const inject = `
window.drawSample=(id,part,duration)=>{
  const n=stops.findIndex(s=>s.id===(id==='macaques'?'monkey':id))
  if(n<0)throw Error('Unknown shot '+id)
  if(index!==n||part===0) jump(n)
  let s=stops[index],t=part*duration
  time=t+2
  const isSunset=id==='giraffe'
  if(sunset!==isSunset){sunset=isSunset;applyMood()}
  angle=t*.14
  swingAngle=t*1.1
  const p=new V(s.x,0,s.z)
  const [tx,tz]=s.focusPoint??s.look
  const target=new V(tx,0,tz)
  camera.zoom=({east:.87,monkey:1.02,macaques:8.3,elephant:1.54,lion:4.9,tiger:6.1,rhino:2.72,giraffe:1.04,hill:1.59,tomb:.81}[id]||1)
  camera.updateProjectionMatrix()
  if(id==='hill'||id==='tomb'){
    const d=p.clone().sub(target)
    d.applyAxisAngle(new V(0,1,0),(part-.5)*(id==='hill'?.18:.105))
    p.copy(target).addScaledVector(d,1.08-.12*part)
    p.y=height(p.x,p.z)+1.83
    target.y=height(tx,tz)+s.focusH
  }else if(id==='sakura'){
    distance=s.m+part*5.2
    p.copy(route.getPointAt(distance/length))
    target.copy(route.getPointAt((distance+14)/length))
    target.y=height(target.x,target.z)+2.45
    p.y=height(p.x,p.z)+1.75
  }else if(id==='monkey'||id==='macaques'){
    const [mx,mz]=MONKEY_INFO.center
    const deck=LEVELS.monkeyDeck
    const angle=MONKEY_INFO.axisRad
    function axial(u,y,v){
      return new V(mx+u*Math.cos(angle)-v*Math.sin(angle),deck+y,mz+u*Math.sin(angle)+v*Math.cos(angle))
    }
    if(id==='monkey'){
      p.copy(axial(5.0-6*part,18-13*part,18-2*part))
      target.copy(axial(0,1.2,0))
    }else{
      p.copy(axial(.9-part,2.3,13.7))
      lens.open('monkey')
      lens.aim(target)
      target.y-=.075
    }
  }else{
    const vector=p.clone().sub(target)
    const turn=id==='lion'?-.043+.031*part:id==='tiger'?(part-.5)*.029:(part-.5)*(id==='east'?.062:id==='rhino'?.14:.086)
    vector.applyAxisAngle(new V(0,1,0),turn)
    p.copy(target).addScaledVector(vector,1.04-part*.075)
    target.y=height(target.x,target.z)+(s.lookH??2) - (id==='giraffe'?.4:id==='east'?.1:.23)
    p.y=height(p.x,p.z)+(id==='east'?1.68:id==='elephant'?2.18:2.36)
  }
  const wantFar=id==='monkey'?350:166
  if(camera.far!==wantFar){camera.far=wantFar;camera.updateProjectionMatrix()}
  spinWheel(angle)
  spinSwing(swingAngle,1)
  camera.position.copy(p);camera.lookAt(target)
  scene.fog.density=id==='monkey'?.003:.0078
  setSceneMood(isSunset?1:0,sunOffset,scene.fog.color,scene.fog.density)
  updateScene(time,camera)
  if(part===0||id==='sakura'){
    const c=id==='monkey'?new V(MONKEY_INFO.center[0],LEVELS.monkeyDeck,MONKEY_INFO.center[1]):p
    sun.position.copy(c).add(sunOffset)
    sun.target.position.copy(c)
    renderer.shadowMap.needsUpdate=true
  }
  petals.visible=id==='sakura'
  if(petals.visible){fall(time);petals.instanceMatrix.needsUpdate=true}
  renderFrame(scene,camera,true,sunset)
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
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0], { timeout: 90000 })
  await page.waitForFunction(() => window.drawSample !== undefined, null, {
    timeout: 90000,
  })
  for (const [id, duration] of shots) {
    await mkdir(out + '/' + id, { recursive: true })
    const count = probe ? 2 : Math.round(duration * fps)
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
      if (errors.length) throw Error(errors.join('\n'))
      await writeFile(dest, Buffer.from(jpeg, 'base64'))
      console.log(id, i, count, Date.now() - start, 'ms')
    }
  }
} finally {
  await browser.close()
  await server.close()
}
