// Read-only browser checks for the start-page search interaction.
// External search navigation is fulfilled locally before it reaches its provider.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('@playwright/test')

const base = (process.env.DEVLOG_URL || 'http://127.0.0.1:5186/devlog').replace(/\/$/, '')
const artifacts = path.resolve(__dirname, '../.artifacts')
const providers = ['百度', '必应', 'Google', '搜狗', '360 搜索', '微博', 'BiliBili', 'Github', '知乎']
const checks = []
const errors = []

function controls(page) {
  return {
    input: page.getByRole('searchbox', { name: '搜索关键词', exact: true }),
    submit: page.getByRole('button', { name: '提交搜索', exact: true }),
    toggle: page.getByRole('button', { name: '选择搜索引擎', exact: true }),
    panel: page.getByRole('group', { name: '搜索引擎', exact: true, includeHidden: true }),
    area: page.locator('.portal-search-area'),
  }
}

async function go(page) {
  await page.goto(base + '/')
  await page.waitForLoadState('networkidle')
}

async function open(page, touch = false) {
  const ui = controls(page)
  if (touch) await ui.input.tap()
  else await ui.input.click()
  await ui.panel.waitFor({ state: 'visible' })
  await page.waitForFunction(() => document.querySelector('.portal-search-area')?.classList.contains('is-open'))
  assert.ok(await page.locator('.portal').evaluate(element => element.classList.contains('is-searching')))
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.portal'), '::before').filter.includes('blur('))
  return ui
}

async function closed(page) {
  const ui = controls(page)
  await ui.panel.waitFor({ state: 'hidden' })
  assert.equal(await ui.area.evaluate(element => element.classList.contains('is-open')), false)
  assert.equal(await page.locator('.portal').evaluate(element => element.classList.contains('is-searching')), false)
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.portal'), '::before').filter === 'none')
}

async function fits(page) {
  const viewport = page.viewportSize()
  const panel = await controls(page).panel.boundingBox()
  assert.ok(panel && panel.x >= -1 && panel.x + panel.width <= viewport.width + 1, 'search panel fits viewport width')
  assert.ok(panel.y >= -1 && panel.y + panel.height <= viewport.height + 1, 'search panel fits viewport height')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'search does not create horizontal overflow')
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'search does not extend the start page')
}

async function providerList(page) {
  const { panel } = controls(page)
  for (const provider of providers) {
    assert.equal(await panel.getByRole('button', { name: provider, exact: true }).count(), 1, `${provider} exists exactly once`)
  }
  assert.equal(await panel.getByRole('button', { name: '站内文章', exact: true }).count(), 1)
  assert.equal(await panel.locator('button[aria-pressed="true"]').count(), 1, 'one search destination is selected')
}

async function emptySearch(page) {
  const ui = controls(page)
  const count = page.context().pages().length
  for (const text of ['', '   ']) {
    await ui.input.fill(text)
    await ui.input.press('Enter')
    await page.waitForTimeout(120)
    assert.equal(page.url(), base + '/', 'blank searches keep the start page')
    assert.equal(page.context().pages().length, count, 'blank searches do not open a new page')
  }
}

async function interaction(page, width, touch) {
  await go(page)
  const ui = await open(page, touch)
  await providerList(page)
  assert.equal(await ui.panel.getByRole('button', { name: '必应', exact: true }).getAttribute('aria-pressed'), 'true', 'new browsers default to Bing')
  assert.ok(['left', 'start'].includes(await ui.input.evaluate(element => getComputedStyle(element).textAlign)), 'focused search text aligns to the left')
  assert.equal(await page.locator('.portal-clock').evaluate(element => getComputedStyle(element).filter), 'none', 'the clock stays sharp')
  assert.equal(await page.locator('.portal-header').evaluate(element => getComputedStyle(element).filter), 'none', 'navigation stays sharp')
  assert.equal(await page.locator('.portal').evaluate(element => getComputedStyle(element).filter), 'none', 'the page itself is not blurred')
  await fits(page)
  await ui.input.fill('搜索互动预览')
  await page.screenshot({ path: path.join(artifacts, `portal-search-${width}.png`) })
  checks.push(`${width}: focused panel, default provider and background blur`)

  await ui.input.press('Escape')
  await closed(page)
  assert.ok(await ui.input.evaluate(element => element === document.activeElement), 'Escape retains input focus')
  await page.waitForTimeout(80)
  assert.equal(await ui.panel.isVisible(), false, 'Escape does not reopen through focus')
  await open(page, touch)
  checks.push(`${width}: Escape closes and clicking the focused input reopens`)

  if (touch) await page.locator('.portal-clock').tap()
  else await page.locator('.portal-clock').click()
  await closed(page)
  await open(page, touch)
  await page.locator('.portal-brand').focus()
  await closed(page)
  await open(page, touch)
  checks.push(`${width}: outside click and focus exit close the panel`)

  await emptySearch(page)
  checks.push(`${width}: empty and whitespace searches remain local`)

  await open(page, touch)
  const google = ui.panel.getByRole('button', { name: 'Google', exact: true })
  if (touch) await google.tap()
  else await google.click()
  await page.reload()
  await page.waitForLoadState('networkidle')
  await open(page, touch)
  assert.equal(await controls(page).panel.getByRole('button', { name: 'Google', exact: true }).getAttribute('aria-pressed'), 'true')
  checks.push(`${width}: provider selection persists after reload`)

  const query = '中文 空格 &?# + 搜索'
  const intercepted = []
  const searchHost = url => url.hostname === 'www.google.com' || url.hostname === 'google.com'
  const external = url => ['http:', 'https:'].includes(url.protocol) && url.origin !== new URL(base).origin
  const handler = async route => {
    intercepted.push(route.request().url())
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Locally intercepted search</title><p>Search navigation test only.</p>' })
  }
  await page.context().route(external, handler)
  try {
    await controls(page).input.fill(query)
    const popupPromise = page.context().waitForEvent('page')
    await controls(page).input.press('Enter')
    const popup = await popupPromise
    await popup.waitForURL(url => url.href !== 'about:blank')
    await popup.waitForLoadState('domcontentloaded')
    const url = new URL(popup.url())
    assert.ok(searchHost(url), 'Google selection opens a Google search destination')
    assert.equal(url.searchParams.get('q'), query, 'external search encodes the complete keyword')
    assert.equal(page.url(), base + '/', 'external search leaves the start page open')
    assert.ok(intercepted.some(value => new URL(value).searchParams.get('q') === query), 'the provider request was intercepted locally')
    assert.equal(await popup.evaluate(() => window.opener === null), true, 'external search cannot access its opener')
    await popup.close()
  } finally {
    await page.context().unroute(external, handler)
  }
  checks.push(`${width}: external search opens safely with encoded keywords and no provider request`)

  const api = await page.request.get(base + '/api/articles?size=1')
  const data = await api.json()
  assert.equal(data.code, 200)
  assert.ok(data.data.list.length > 0)
  const keyword = data.data.list[0].title.slice(0, 6)
  await open(page, touch)
  const site = controls(page).panel.getByRole('button', { name: '站内文章', exact: true })
  if (touch) await site.tap()
  else await site.click()
  await page.reload()
  await page.waitForLoadState('networkidle')
  await open(page, touch)
  assert.equal(await controls(page).panel.getByRole('button', { name: '站内文章', exact: true }).getAttribute('aria-pressed'), 'true')
  await controls(page).input.fill(keyword)
  await controls(page).input.press('Enter')
  await page.waitForURL(url => url.pathname.endsWith('/articles') && url.searchParams.get('q') === keyword)
  await page.waitForLoadState('networkidle')
  await page.locator('.search-results-list article').first().waitFor()
  assert.ok(await page.locator('.search-results-list article').count() > 0)
  checks.push(`${width}: saved site search returns real article results`)
}

async function compact(browser, viewport, name) {
  const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true })
  page.on('pageerror', error => errors.push(error.message))
  try {
    await go(page)
    const { panel } = await open(page, true)
    await providerList(page)
    await fits(page)
    const site = panel.getByRole('button', { name: '站内文章', exact: true })
    await site.scrollIntoViewIfNeeded()
    await site.tap()
    await open(page, true)
    await fits(page)
    await page.screenshot({ path: path.join(artifacts, `portal-search-${name}.png`) })
    checks.push(`${name}: constrained-height panel scrolls to its last option without page overflow`)
  } finally { await page.close() }
}

;(async () => {
  fs.mkdirSync(artifacts, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined })
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 1000 : 844 }, isMobile: width === 390, hasTouch: width === 390 })
      page.on('pageerror', error => errors.push(error.message))
      try { await interaction(page, width, width === 390) }
      finally { await page.close() }
    }
    await compact(browser, { width: 640, height: 320 }, 'landscape')
    await compact(browser, { width: 390, height: 500 }, 'keyboard-height')
    assert.deepEqual(errors, [])
    console.log(JSON.stringify({ passed: checks.length, checks }, null, 2))
  } finally { await browser.close() }
})().catch(error => {
  console.error(error)
  process.exitCode = 1
})
