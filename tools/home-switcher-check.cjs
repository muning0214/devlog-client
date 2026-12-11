// Focused, read-only checks for the shared homepage navigation switcher.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('@playwright/test')

const base = (process.env.DEVLOG_URL || 'http://127.0.0.1:5186/devlog').replace(/\/$/, '')
const artifacts = path.resolve(__dirname, '../.artifacts')
const destinations = [
  { label: '博客', path: '/blog' },
  { label: '起始页', path: '/' },
  { label: '内容', path: '/articles' },
  { label: '专栏', path: '/categories' },
]
const checks = []
const errors = []

function controls(page) {
  return {
    trigger: page.getByRole('button', { name: '切换首页', exact: true, includeHidden: true }),
    panel: page.getByRole('navigation', { name: '首页切换', exact: true, includeHidden: true }),
  }
}

async function parentToggle(page) {
  return page.getByRole('button', {
    name: await page.locator('.portal').count() ? '展开首页导航' : '展开导航',
    exact: true,
  })
}

async function openParent(page) {
  const toggle = await parentToggle(page)
  if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') !== 'true') {
    await toggle.tap()
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
  }
}

async function go(page, route) {
  await page.goto(base + route)
  await page.waitForLoadState('networkidle')
}

async function noOverflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'navigation must not create horizontal overflow')
}

async function visibleEntries(page) {
  const { trigger, panel } = controls(page)
  await panel.waitFor({ state: 'visible' })
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
  assert.equal(await panel.getByRole('link').count(), destinations.length)
  for (const destination of destinations) {
    const link = panel.getByRole('link', { name: destination.label, exact: true })
    assert.ok(await link.isVisible(), `${destination.label} is visible`)
    const href = await link.getAttribute('href')
    assert.equal(new URL(href, base + '/').href, base + destination.path)
  }
  return { trigger, panel }
}

async function panelFitsViewport(page) {
  const { panel } = controls(page)
  const box = await panel.boundingBox()
  const viewport = page.viewportSize()
  assert.ok(box && box.x >= -1 && box.x + box.width <= viewport.width + 1, 'switcher panel stays inside viewport width')
  assert.ok(box.y >= -1 && box.y + box.height <= viewport.height + 1, 'switcher panel stays inside viewport height')
  await noOverflow(page)
}

async function desktop(page, route, name) {
  await go(page, route)
  const { trigger, panel } = controls(page)
  await trigger.hover()
  await visibleEntries(page)
  for (const destination of destinations) {
    await panel.getByRole('link', { name: destination.label, exact: true }).hover()
    assert.ok(await panel.isVisible(), 'moving from trigger into the panel keeps it open')
  }
  await panelFitsViewport(page)
  await page.screenshot({ path: path.join(artifacts, `home-switcher-desktop-${name}.png`) })
  checks.push(`1440 ${name}: hover and four destinations`)

  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  assert.ok(await trigger.evaluate(element => element === document.activeElement), 'Escape closes a hover-opened menu and restores focus')
  await page.mouse.move(20, 800)
  await trigger.hover()
  await panel.waitFor({ state: 'visible' })
  checks.push(`1440 ${name}: Escape closes a hover-opened menu`)

  await page.mouse.click(20, 800)
  await panel.waitFor({ state: 'hidden' })
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
  checks.push(`1440 ${name}: outside click closes`)

  await trigger.focus()
  await trigger.press('ArrowDown')
  await panel.waitFor({ state: 'visible' })
  assert.ok(await panel.getByRole('link', { name: '博客', exact: true }).evaluate(element => element === document.activeElement))
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  assert.ok(await trigger.evaluate(element => element === document.activeElement), 'Escape restores focus to the trigger')
  await trigger.press('ArrowUp')
  await panel.waitFor({ state: 'visible' })
  assert.ok(await panel.getByRole('link', { name: '专栏', exact: true }).evaluate(element => element === document.activeElement))
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  checks.push(`1440 ${name}: keyboard open and Escape focus restoration`)
}

async function touchRoutes(page, source, name) {
  for (const destination of destinations) {
    await go(page, source)
    await openParent(page)
    const { trigger, panel } = controls(page)
    await trigger.tap()
    await visibleEntries(page)
    await panelFitsViewport(page)
    await panel.getByRole('link', { name: destination.label, exact: true }).tap()
    await page.waitForURL(base + destination.path)
    await page.waitForLoadState('networkidle')
    const current = controls(page)
    assert.equal(await current.trigger.getAttribute('aria-expanded'), 'false', 'selected destination closes its submenu')
    assert.equal(await (await parentToggle(page)).getAttribute('aria-expanded'), 'false', 'selected destination closes the mobile parent navigation')
    assert.equal(await current.panel.isVisible(), false)
    await noOverflow(page)
    checks.push(`390 touch ${name}: ${destination.label} route and closed navigation`)
  }
}

;(async () => {
  fs.mkdirSync(artifacts, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined })
  try {
    const desktopPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    desktopPage.on('pageerror', error => errors.push(error.message))
    await desktop(desktopPage, '/blog', 'blog')
    await desktop(desktopPage, '/', 'portal')
    await desktopPage.close()

    const touch = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    touch.on('pageerror', error => errors.push(error.message))
    await touchRoutes(touch, '/blog', 'blog')
    await touchRoutes(touch, '/', 'portal')
    await touch.close()

    const short = await browser.newPage({ viewport: { width: 640, height: 320 }, hasTouch: true, isMobile: true })
    await go(short, '/')
    await openParent(short)
    await controls(short).trigger.tap()
    await controls(short).panel.waitFor({ state: 'visible' })
    await panelFitsViewport(short)
    await controls(short).panel.getByRole('link', { name: '专栏', exact: true }).scrollIntoViewIfNeeded()
    assert.ok(await controls(short).panel.getByRole('link', { name: '专栏', exact: true }).isVisible())
    await short.screenshot({ path: path.join(artifacts, 'home-switcher-short-landscape.png') })
    checks.push('640x320 portal: scrollable panel remains inside screen')
    await short.close()

    const tablet = await browser.newPage({ viewport: { width: 880, height: 1000 }, hasTouch: true, isMobile: true })
    await go(tablet, '/blog')
    await openParent(tablet)
    await controls(tablet).trigger.tap()
    await visibleEntries(tablet)
    await panelFitsViewport(tablet)
    checks.push('880 blog: tablet navigation panel remains inside screen')
    await tablet.close()

    assert.deepEqual(errors, [])
    console.log(JSON.stringify({ passed: checks.length, checks }, null, 2))
  } finally {
    await browser.close()
  }
})().catch(error => {
  console.error(error)
  process.exitCode = 1
})
