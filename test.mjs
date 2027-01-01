import { chromium } from 'playwright-core'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { stops } from './park.js'
import { createServer } from 'vite'

const chromePath =
  process.env.CHROME ||
  ['/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p))
if (!chromePath) throw Error('No Chromium/Chrome executable found')

const server = await createServer({
  server: { port: 5211, hmr: false, watch: null },
})
await server.listen()
const browser = await chromium.launch({
  executablePath: chromePath,
  args: ['--enable-unsafe-swiftshader', '--no-sandbox'],
})
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text())
      errors.push(m.text())
    }
  })
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      if (fn.name !== 'tick') return raf(fn)
      window.frame = () => fn(performance.now())
    }
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => typeof window.frame === 'function')
  await page.evaluate(() => window.frame())
  await page.waitForSelector('#loading', { state: 'hidden' })
  async function capture(name) {
    const contrast = await page.evaluate((check) => {
      window.frame()
      if (!check) return null
      // Sample before the browser discards the WebGL back buffer. UI
      // controls must not hide a failed HDR pass or a blank resized target.
      const gl = document.querySelector('#view').getContext('webgl2')
      const w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight
      const pixels = new Uint8Array(4 * w * h)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let lo = 255,
        hi = 0
      for (let i = 1; i < pixels.length; i += 4 * 113) {
        lo = Math.min(lo, pixels[i])
        hi = Math.max(hi, pixels[i])
      }
      return hi - lo
    }, ['east', 'lens-mobile', 'study', 'sunset', 'quality'].includes(name))
    if (contrast !== null)
      assert.ok(contrast > 32, `Blank or flat WebGL output in ${name}`)
    if (process.env.SHOTS)
      await page.screenshot({ path: process.env.SHOTS + '/' + name + '.jpg' })
  }
  for (const [i, s] of stops.entries()) {
    await page.click('#guide')
    await page.click('#list button:nth-child(' + (i + 1) + ')')
    assert.equal(await page.textContent('#name'), s.name)
    assert.ok(page.url().endsWith('#' + s.id))
    await capture(s.id)
    if (['sakura', 'rhino'].includes(s.id)) {
      await page.click('#immerse')
      assert.equal(await page.isVisible('main'), false)
      await capture(s.id + '-view')
      await page.keyboard.press('Escape')
      assert.equal(await page.isVisible('main'), true)
    }
    if (s.zoom && s.id !== 'pond') {
      if (s.id === 'lion') await page.keyboard.press('f')
      else await page.click('#binoculars')
      assert.equal(
        await page.getAttribute('#binoculars', 'aria-pressed'),
        'true',
      )
      await capture(s.id + '-detail')
      const startZoom = parseFloat(await page.textContent('#magnification'))
      await page.click('#zoom-in')
      assert.ok(
        parseFloat(await page.textContent('#magnification')) > startZoom,
      )
      await page.click('#zoom-out')
      if (['monkey', 'giraffe', 'elephant', 'rhino'].includes(s.id)) {
        await page.click('#subject')
        assert.match(await page.textContent('#subject'), /2\//)
        if (s.isMonkey) {
          await page.setViewportSize({ width: 390, height: 780 })
          await capture('lens-mobile')
          await page.setViewportSize({ width: 960, height: 600 })
        }
      } else assert.equal(await page.isVisible('#subject'), false)
      await page.keyboard.press('Escape')
      assert.equal(
        await page.getAttribute('#binoculars', 'aria-pressed'),
        'false',
      )
    }
    if (s.isMonkey) {
      await page.click('#vantage')
      await capture('study')
      assert.equal(await page.isVisible('#study-ruler'), true)
      await page.setViewportSize({ width: 390, height: 780 })
      await capture('study-mobile')
      const bounds = await page
        .locator('#study-ruler g:first-child path')
        .boundingBox()
      assert.ok(
        bounds &&
          bounds.width > 120 &&
          bounds.x >= 0 &&
          bounds.x + bounds.width <= 390,
      )
      await page.setViewportSize({ width: 960, height: 600 })
      await page.click('#vantage')
    }
    if (s.id === 'wheel') {
      // Playable 42m Ferris Wheel ride
      await page.click('#ride')
      await capture('car')
      await page.click('#speed')
      assert.equal(await page.textContent('#speed'), '恢复原速')
      assert.equal(await page.textContent('#name'), '高空游览车')
      await page.keyboard.press('Escape')
      assert.equal(await page.textContent('#name'), s.name)
      // Playable Swing Carousel ride
      await page.click('#swing')
      await capture('swing')
      assert.equal(await page.textContent('#name'), '飓风飞椅')
      await page.keyboard.press('Escape')
      assert.equal(await page.textContent('#name'), s.name)
    }
  }
  await page.click('#guide')
  await page.click('#chart [data-stop="2"]')
  assert.ok(page.url().endsWith('#monkey'))
  await page.click('#next')
  await page.click('#guide')
  await capture('map')
  await page.click('#measure summary')
  assert.equal(await page.textContent('output'), '两点直线约 397 米')
  await page.locator('#chart circle').filter({ hasText: '会泽亭' }).click()
  await page
    .locator('#chart circle')
    .filter({ hasText: '明朝城墙残段' })
    .click()
  assert.equal(await page.textContent('output'), '两点直线约 851 米')
  await page.selectOption('#from', '376')
  await page.selectOption('#to', '369')
  assert.equal(await page.textContent('output'), '两点直线约 111 米')
  await page.selectOption('#from', '750')
  await page.selectOption('#to', '385')
  assert.equal(await page.textContent('output'), '两点直线约 851 米')
  await page.click('#locate')
  await capture('pin')
  assert.ok(await page.isVisible('#marker'))
  assert.match(await page.textContent('#marker'), /明朝城墙残段/)
  await page.click('#back')
  await page.click('#list button:first-child')
  await page.click('#play')
  await page.evaluate(() => window.frame())
  await page.waitForFunction(
    () => parseFloat(document.querySelector('i').style.width) > 0,
  )
  await page.click('#play')
  await page.click('#mood')
  assert.equal(await page.textContent('#mood'), '光影 · 黄昏')
  await page.click('#guide')
  await page.click('#list button:nth-child(2)')
  await capture('sunset')
  await page.click('#mood')
  assert.equal(await page.textContent('#mood'), '光影 · 春日')
  await page.click('#quality')
  await capture('quality')
  assert.deepEqual(errors, [])
  console.log(
    'All 14 stops, both rides, mood toggle, Monkey Hill overhead, mobile map & autoplay passed',
  )
} finally {
  await browser.close()
  await server.close()
}
