import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { stops } from './park.js'
import { createServer } from 'vite'
const server = await createServer({
  server: { port: 5211, hmr: false, watch: null },
})
await server.listen()
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader', '--no-sandbox'],
})
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 510 } })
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
  // Advance one rendered frame per assertion on software-only CI.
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
    await page.evaluate(() => window.frame())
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
    if (s.isolated) {
      await page.click('#vantage')
      await capture('study')
      assert.equal(await page.isVisible('#study-ruler'), true)
      await page.setViewportSize({ width: 390, height: 780 })
      await capture('study-mobile')
      const bounds = await page
        .locator('#study-ruler g:first-child path')
        .boundingBox()
      // A complete island needs room on both sides for the ditch and its railing.
      assert.ok(
        bounds.width > 200 && bounds.x > 32 && bounds.x + bounds.width < 358,
      )
      await page.click('#vantage')
    }
    if (s.id === 'wheel') {
      await page.click('#ride')
      await capture('car')
      await page.click('#speed')
      assert.equal(await page.textContent('#speed'), '恢复原速')
      assert.equal(await page.textContent('#name'), '乘坐中')
      await page.keyboard.press('Escape')
      assert.equal(await page.textContent('#name'), s.name)
    }
  }
  await page.click('#next')
  await page.click('#guide')
  await capture('map')
  await page.click('#measure summary')
  assert.equal(await page.textContent('output'), '两点直线约 398 米')
  await page.locator('#chart circle').filter({ hasText: '会泽亭' }).click()
  await page
    .locator('#chart circle')
    .filter({ hasText: '明朝城墙残段' })
    .click()
  assert.equal(await page.textContent('output'), '两点直线约 852 米')
  await page.selectOption('#from', '376')
  await page.selectOption('#to', '369')
  assert.equal(await page.textContent('output'), '两点直线约 111 米')
  await page.selectOption('#from', '750')
  await page.selectOption('#to', '385')
  assert.equal(await page.textContent('output'), '两点直线约 852 米')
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
  await page.click('#quality')
  await capture('quality')
  assert.deepEqual(errors, [])
  console.log('All stops, ride, mobile map and autoplay passed')
} finally {
  await browser.close()
  await server.close()
}
