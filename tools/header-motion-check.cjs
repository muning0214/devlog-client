// Read-only checks for the reading header's repeating text and real CSS motion.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('@playwright/test')

const base = (process.env.DEVLOG_URL || 'http://127.0.0.1:5186/devlog').replace(/\/$/, '')
const artifacts = path.resolve(__dirname, '../.artifacts')
const checks = []
const errors = []

const fullText = page => page.locator('.reading-typewriter .reading-subtitle-sr').innerText()
const visibleText = page => page.locator('.reading-typewriter > span[aria-hidden="true"]').evaluate(element => element.textContent.replace(/\|$/, ''))

async function go(page, route) {
  await page.goto(base + route)
  await page.waitForLoadState('networkidle')
}

async function switchTo(page, label, pathname) {
  const parent = page.getByRole('button', { name: '展开导航', exact: true })
  if (await parent.isVisible() && await parent.getAttribute('aria-expanded') !== 'true') await parent.click()
  const trigger = page.getByRole('button', { name: '切换首页', exact: true })
  await trigger.focus()
  await trigger.press('ArrowDown')
  await page.getByRole('navigation', { name: '首页切换', exact: true }).getByRole('link', { name: label, exact: true }).click()
  await page.waitForURL(base + pathname)
  await page.waitForLoadState('networkidle')
}

async function clockCycle(browser, viewport) {
  const page = await browser.newPage({ viewport, reducedMotion: 'no-preference' })
  page.on('pageerror', error => errors.push(error.message))
  try {
    // Load settings normally, then enter Home through real navigation with time paused.
    await page.clock.install({ time: new Date('2026-12-11T06:00:00Z') })
    await go(page, '/articles')
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 50))
    await switchTo(page, '博客', '/blog')
    const text = await fullText(page)
    const length = Array.from(text).length
    assert.ok(length > 3, 'the configured subtitle is available')
    assert.equal(await visibleText(page), '')
    await page.clock.runFor(2900)
    assert.equal(await visibleText(page), '', 'the initial pause is real')
    checks.push(`${viewport.width}: configured subtitle and initial delay`)

    await page.clock.runFor(300 + length * 100)
    assert.equal(await visibleText(page), text, 'the first complete sentence is typed')
    await page.clock.runFor(2400)
    assert.equal(await visibleText(page), text, 'the complete sentence remains during its pause')
    await page.clock.runFor(800)
    const deleting = await visibleText(page)
    assert.ok(deleting.length > 0 && Array.from(deleting).length < length, 'the sentence is visibly deleting')
    await page.clock.runFor(length * 100 + 200)
    assert.equal(await visibleText(page), '', 'the sentence is fully erased')
    await page.clock.runFor(2000)
    assert.equal(await visibleText(page), '', 'the empty sentence has its own pause')
    checks.push(`${viewport.width}: typing, hold, deletion and empty pause`)

    await page.clock.runFor(1500 + length * 100)
    assert.equal(await visibleText(page), text, 'a second complete sentence proves repetition')
    checks.push(`${viewport.width}: second complete typing cycle`)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(await visibleText(page), text, 'runtime reduced motion displays the full sentence')
    await page.clock.runFor(30000)
    assert.equal(await visibleText(page), text, 'reduced motion stops the typing clock')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    assert.equal(await visibleText(page), '', 'disabling reduced motion restarts the animation')
    await page.clock.runFor(3200)
    assert.ok((await visibleText(page)).length > 0, 'typing resumes after its initial delay')
    checks.push(`${viewport.width}: runtime reduced-motion stop and restart`)

    await switchTo(page, '内容', '/articles')
    assert.equal(await page.locator('.reading-typewriter').count(), 0)
    await page.locator('.journal-card').first().waitFor()
    await page.clock.runFor(60000)
    assert.equal(await page.locator('.reading-typewriter').count(), 0)
    assert.ok(await page.locator('.journal-card').count() > 0, 'other pages remain usable after leaving Home')
    await switchTo(page, '博客', '/blog')
    assert.equal(await visibleText(page), '')
    await page.clock.runFor(2900)
    assert.equal(await visibleText(page), '', 'returning Home starts a clean initial delay')
    checks.push(`${viewport.width}: leaving Home and restarting without stale updates`)
  } finally { await page.close() }
}

async function sample(page) {
  return page.evaluate(() => {
    const values = selector => {
      const element = document.querySelector(selector)
      const style = getComputedStyle(element)
      return {
        maskPosition: style.maskPosition || style.webkitMaskPosition,
        maskImage: style.maskImage || style.webkitMaskImage,
        transform: style.transform,
        opacity: style.opacity,
        animations: element.getAnimations().map(animation => ({ time: animation.currentTime, state: animation.playState })),
      }
    }
    return {
      front: values('.wave-front'),
      back: values('.wave-back'),
      arrow: values('.hero-scroll-icon'),
      cursor: values('.typing-cursor'),
    }
  })
}

async function realMotion(browser, viewport) {
  // Keep native time on this page: computed mask positions prove actual rendered motion.
  const page = await browser.newPage({ viewport, reducedMotion: 'no-preference' })
  page.on('pageerror', error => errors.push(error.message))
  try {
    await go(page, '/blog')
    const first = await sample(page)
    await page.waitForTimeout(380)
    const second = await sample(page)
    for (const layer of ['front', 'back']) {
      assert.notEqual(first[layer].maskImage, 'none', 'wave shape comes from a real mask')
      assert.notEqual(first[layer].maskPosition, second[layer].maskPosition, `${layer} wave position changes over real frames`)
      assert.ok(second[layer].animations.some(animation => animation.state === 'running'))
    }
    checks.push(`${viewport.width}: two wave masks move over actual browser frames`)
    assert.notEqual(first.arrow.transform, second.arrow.transform, 'the arrow visibly moves')
    await page.waitForFunction(previous => getComputedStyle(document.querySelector('.typing-cursor')).opacity !== previous, first.cursor.opacity, { timeout: 2000 })
    assert.notEqual(first.cursor.opacity, (await sample(page)).cursor.opacity, 'the cursor visibly blinks')
    assert.ok(await page.locator('.reading-petals .petal').count() > 0)
    checks.push(`${viewport.width}: arrow, cursor and petal animations`)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'motion cannot create page overflow')
    await page.screenshot({ path: path.join(artifacts, `header-motion-${viewport.width}.png`) })

    await page.getByRole('link', { name: '开始阅读', exact: true }).click()
    await page.waitForFunction(() => scrollY > 200)
    assert.ok(await page.locator('#main-content').isVisible(), 'the floating arrow still reaches the reading content')
    checks.push(`${viewport.width}: stable arrow target scrolls to content`)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForFunction(() => {
      const box = document.querySelector('.reading-typewriter')
      return box.querySelector('span[aria-hidden="true"]').textContent.replace(/\|$/, '') === box.querySelector('.reading-subtitle-sr').textContent
    })
    const stopped = await sample(page)
    await page.waitForTimeout(380)
    const still = await sample(page)
    for (const part of ['front', 'back', 'arrow', 'cursor']) {
      assert.equal(stopped[part].maskPosition, still[part].maskPosition)
      assert.equal(stopped[part].transform, still[part].transform)
      assert.equal(stopped[part].opacity, still[part].opacity)
      assert.ok(still[part].animations.every(animation => animation.state !== 'running'))
    }
    assert.equal(await page.locator('.reading-petals').isVisible(), false)
    checks.push(`${viewport.width}: reduced-motion CSS remains still across real frames`)
  } finally { await page.close() }
}

async function configuredSubtitle(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'no-preference' })
  page.on('pageerror', error => errors.push(error.message))
  const configured = '配置里的🌊文字'
  let intercepted = false
  try {
    await page.route('**/api/settings', async route => {
      assert.equal(route.request().method(), 'GET', 'the settings fixture cannot write backend data')
      const response = await route.fetch()
      const envelope = await response.json()
      assert.equal(envelope.code, 200)
      envelope.data.hero_subtitle = configured
      intercepted = true
      await route.fulfill({ response, json: envelope })
    })
    await page.clock.install({ time: new Date('2026-12-11T06:00:00Z') })
    await go(page, '/articles')
    await page.locator('.journal-card').first().waitFor()
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 50))
    await switchTo(page, '博客', '/blog')
    assert.ok(intercepted, 'the test replaces only the public settings response')
    assert.equal(await fullText(page), configured, 'the complete subtitle comes from backend configuration')
    await page.clock.runFor(3500)
    assert.equal(await visibleText(page), '配置里的🌊', 'an emoji is typed as one Unicode character')
    await page.clock.runFor(400)
    assert.equal(await visibleText(page), configured)
    checks.push('settings response controls the sentence; Unicode remains intact without a backend write')
  } finally { await page.close() }
}

;(async () => {
  fs.mkdirSync(artifacts, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined })
  try {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      await clockCycle(browser, viewport)
      await realMotion(browser, viewport)
    }
    await configuredSubtitle(browser)
    assert.deepEqual(errors, [])
    console.log(JSON.stringify({ passed: checks.length, checks }, null, 2))
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
