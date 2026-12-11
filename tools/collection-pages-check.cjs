// Read-only checks for public collection pages. API fixtures affect this browser only.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium, expect } = require('@playwright/test')

const base = (process.env.DEVLOG_URL || 'http://127.0.0.1:5174').replace(/\/$/, '')
const origin = new URL(base).origin
const deployment = new URL(base).hostname === '127.0.0.1' ? 'local' : 'server'
const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../content/import-20261211.json'), 'utf8'),
)
const expectedSlugs = manifest.articles.map((article) => article.slug).sort()
const routes = ['articles', 'categories', 'tags', 'archives', 'moments', 'links', 'about', 'login']
const roots = {
  articles: '.article-library .journal-card',
  categories: '.explore-category-card',
  tags: '.explore-tag-cloud a',
  archives: '.explore-archive__entry',
  moments: '.explore-page--moments',
  links: '.explore-page--links',
  about: '.about-page .about-story .markdown',
  login: '.auth-page .auth-card',
}
const checks = []
const errors = []
const screenshot = (page, name) =>
  page.screenshot({ path: `.artifacts/public-pages-${deployment}-${name}.png` })
async function noOverflow(page) {
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'no horizontal overflow',
  )
}
function observe(page) {
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (new URL(response.url()).origin === origin && response.status() >= 400)
      errors.push(`HTTP ${response.status()} ${response.url()}`)
  })
}
async function open(page, route) {
  await page.goto(`${base}/${route}`, { waitUntil: 'domcontentloaded' })
  await page.locator(roots[route]).first().waitFor()
  await page.waitForFunction(() => !document.querySelector('.state-block .ant-spin-spinning'))
}
async function closeDrawer(page) {
  await page.locator('.ant-drawer-open .ant-drawer-close').click()
  await page.locator('.ant-drawer-open').waitFor({ state: 'hidden' })
}
async function assertShell(page, route, width) {
  assert.equal(
    await page.locator('.profile-banner, .journal-sidebar').count(),
    0,
    'old repeated sidebar removed',
  )
  assert.equal(await page.locator('h1').count(), 1, 'one page title')
  await noOverflow(page)
  if (route === 'login') {
    const image = page.locator('.auth-wallpaper img')
    await expect.poll(() => image.evaluate((element) => element.naturalWidth)).toBeGreaterThan(0)
    assert.match(await image.getAttribute('src'), /portal-dusk\.webp$/)
    await expect(page.getByRole('link', { name: '返回博客首页', exact: true })).toBeVisible()
    await expect(page.getByRole('tab', { name: '密码登录', exact: true })).toBeVisible()
    await expect(page.getByLabel('邮箱', { exact: true })).toBeVisible()
    return
  }
  await expect(page.locator('.journal-shell--collection')).toBeVisible()
  const hero = page.locator('.collection-hero')
  assert.equal(Math.round((await hero.boundingBox()).width), width, 'full-width illustration hero')
  const heroStyle = await hero.evaluate((element) => ({
    image: getComputedStyle(element).backgroundImage,
    radius: getComputedStyle(element).borderRadius,
  }))
  assert.ok(!heroStyle.image.includes('landscape.webp'), 'old mountain banner replaced')
  assert.equal(heroStyle.radius, '0px')
  await expect(page.locator('.journal-header')).not.toHaveClass(/is-scrolled/)
  assert.equal(
    await page
      .locator('.journal-header')
      .evaluate((element) => getComputedStyle(element).backgroundColor),
    'rgba(0, 0, 0, 0)',
  )
  assert.equal(await page.locator('.reading-nav-emoji').count(), 4)
  const maximumScroll = await page.evaluate(
    () => document.documentElement.scrollHeight - innerHeight,
  )
  if (maximumScroll > 80) {
    await page.evaluate(() =>
      window.scrollTo({
        top: Math.min(380, document.documentElement.scrollHeight - innerHeight),
        behavior: 'instant',
      }),
    )
    await expect(page.locator('.journal-header')).toHaveClass(/is-scrolled/)
    assert.equal(
      await page
        .locator('.journal-header')
        .evaluate((element) => getComputedStyle(element).position),
      'fixed',
    )
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect(page.locator('.journal-header')).not.toHaveClass(/is-scrolled/)
  }
}
async function fixturePages(browser, viewport) {
  const context = await browser.newContext({
    viewport,
    reducedMotion: 'reduce',
    colorScheme: 'light',
  })
  const page = await context.newPage()
  observe(page)
  await page.route('**/api/links', (route) => route.fulfill({ json: { code: 200, data: [] } }))
  await page.route('**/api/moments?**', (route) =>
    route.fulfill({ json: { code: 200, data: { list: [], total: 0, total_pages: 1 } } }),
  )
  for (const route of ['links', 'moments']) {
    await open(page, route)
    await expect(page.locator('.explore-empty')).toBeVisible()
    await page.getByRole('link', { name: '去读文章', exact: true }).click()
    await expect(page).toHaveURL(`${base}/articles`)
    await expect(page.locator('.journal-card')).toHaveCount(expectedSlugs.length)
  }
  await page.unroute('**/api/links')
  await page.route('**/api/links', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: [
          {
            id: 901,
            name: '浏览器测试友链',
            description: '仅用于展示验证，不会写入数据库。',
            url: 'https://example.test/friend',
            avatar: '/images/portal-dusk.webp',
          },
          {
            id: 902,
            name: '协议校验示例',
            description: '无效协议保持不可点击。',
            url: 'javascript:alert(1)',
            avatar: '',
          },
        ],
      },
    }),
  )
  await open(page, 'links')
  await expect(page.locator('.explore-friend-card')).toHaveCount(2)
  const friend = page.locator('.explore-friend-card').first()
  await expect(friend).toHaveAttribute('href', 'https://example.test/friend')
  await expect(friend).toHaveAttribute('target', '_blank')
  assert.match(await friend.getAttribute('rel'), /noopener/)
  assert.equal(await page.locator('.explore-friend-card').nth(1).getAttribute('href'), null)
  const avatar = friend.locator('img')
  await avatar.scrollIntoViewIfNeeded()
  await expect.poll(() => avatar.evaluate((element) => element.naturalWidth)).toBeGreaterThan(0)
  await noOverflow(page)
  await screenshot(page, `${viewport.width}-friends-fixture`)
  await page.unroute('**/api/moments?**')
  await page.route('**/api/moments?**', (route) => {
    const second = new URL(route.request().url()).searchParams.get('page') === '2'
    return route.fulfill({
      json: {
        code: 200,
        data: {
          list: [
            {
              id: second ? 904 : 903,
              content: second ? '这是第二页动态。' : '这是第一页动态。',
              image_path: second ? '' : '/images/reading-sea.webp',
              location: '浏览器测试',
              created_at: '2026-12-11T12:00:00',
            },
          ],
          total: 2,
          total_pages: 2,
        },
      },
    })
  })
  await open(page, 'moments')
  const momentImage = page.locator('.explore-moment img')
  await momentImage.scrollIntoViewIfNeeded()
  await expect
    .poll(() => momentImage.evaluate((element) => element.naturalWidth))
    .toBeGreaterThan(0)
  await expect(page.locator('.explore-moment')).toContainText('这是第一页动态。')
  await page.getByRole('button', { name: '下一页 →', exact: true }).click()
  await expect(page.locator('.explore-moment')).toContainText('这是第二页动态。')
  await expect(page.getByRole('button', { name: '下一页 →', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '← 上一页', exact: true }).click()
  await expect(page.locator('.explore-moment')).toContainText('这是第一页动态。')
  await noOverflow(page)
  await screenshot(page, `${viewport.width}-moments-fixture`)
  checks.push(
    `${viewport.width}: real empty-state recovery and fixture friends/images/moment pagination`,
  )
  await context.close()
}

;(async () => {
  fs.mkdirSync('.artifacts', { recursive: true })
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  })
  try {
    const api = await browser.newContext()
    const response = await api.request.get(`${base}/api/articles?size=50`)
    assert.equal(response.status(), 200)
    const articles = (await response.json()).data
    assert.equal(articles.total, expectedSlugs.length)
    assert.deepEqual(articles.list.map((article) => article.slug).sort(), expectedSlugs)
    const stats = (await (await api.request.get(`${base}/api/statistics`)).json()).data
    assert.equal(stats.articles, expectedSlugs.length)
    await api.close()
    checks.push('published article set and statistics match the seven uploaded manuscripts')

    for (const viewport of [
      { width: 1440, height: 1000 },
      { width: 390, height: 844 },
    ]) {
      const context = await browser.newContext({
        viewport,
        reducedMotion: 'reduce',
        colorScheme: 'light',
      })
      await context.addInitScript(() =>
        localStorage.setItem('devlog-portal-preferences-v1', JSON.stringify({ petals: false })),
      )
      const page = await context.newPage()
      observe(page)
      for (const route of routes) {
        await open(page, route)
        await assertShell(page, route, viewport.width)
        if (route === 'articles') {
          await expect(page.locator('.journal-card')).toHaveCount(expectedSlugs.length)
          assert.equal(
            await page
              .locator('.journal-cards')
              .evaluate(
                (element) => getComputedStyle(element).gridTemplateColumns.split(' ').length,
              ),
            viewport.width > 1100 ? 3 : 1,
          )
        }
        if (route === 'archives')
          await expect(page.locator('.explore-archive__entry')).toHaveCount(expectedSlugs.length)
        if (route === 'about') {
          await expect(page.locator('.about-statistics__grid strong').first()).toHaveText(
            String(expectedSlugs.length),
          )
          const text = await page.locator('#main-content').innerText()
          assert.ok(
            !/E:\\demo|React\s*19/i.test(text),
            'default About contains no demo path or incorrect stack',
          )
        }
        await screenshot(page, `${viewport.width}-${route}`)
        checks.push(`${viewport.width}: ${route} layout, real content and no old sidebar/overflow`)
      }
      await open(page, 'categories')
      await page.locator('.explore-category-card').filter({ hasText: '技术手记' }).click()
      await expect(page.locator('.filter-caption')).toContainText('技术手记')
      await expect(page.locator('.journal-card')).toHaveCount(expectedSlugs.length)
      await open(page, 'tags')
      await page.locator('.explore-tag-cloud a').first().click()
      await expect(page.locator('.filter-caption')).toContainText('#')
      await expect(page.locator('.journal-card').first()).toBeVisible()
      await open(page, 'archives')
      const archiveLink = page.locator('.explore-archive__entry').first()
      const title = await archiveLink.locator('span').innerText()
      await archiveLink.click()
      await expect(page.locator('.article-hero h1')).toHaveText(title)
      checks.push(`${viewport.width}: category/tag filters and archive-to-article navigation`)
      await open(page, 'articles')
      if (viewport.width < 900) {
        await page.getByRole('button', { name: '展开导航', exact: true }).click()
        await expect(page.getByRole('navigation', { name: '主导航' })).toHaveClass(/is-open/)
        await page
          .getByRole('navigation', { name: '主导航' })
          .getByRole('link', { name: /归档/ })
          .click()
        await expect(page).toHaveURL(`${base}/archives`)
        await expect(page.getByRole('button', { name: '展开导航', exact: true })).toHaveAttribute(
          'aria-expanded',
          'false',
        )
      }
      await page.getByRole('button', { name: '打开阅读设置', exact: true }).click()
      const checkbox = page.getByRole('checkbox', { name: '显示飘落花瓣', exact: true })
      await checkbox.check()
      await expect(page.locator('.portal-petals')).toHaveCount(1)
      assert.equal(
        await page
          .locator('.portal-petals')
          .evaluate((element) => getComputedStyle(element).display),
        'none',
        'reduced motion hides petals',
      )
      await checkbox.uncheck()
      await closeDrawer(page)
      assert.equal(
        await page
          .locator('.wave-front')
          .evaluate((element) => getComputedStyle(element).animationName),
        'none',
        'reduced-motion wave stops',
      )
      await page.getByRole('button', { name: '切换深色', exact: true }).click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      for (const route of routes) {
        await open(page, route)
        await noOverflow(page)
        if (route !== 'login')
          assert.notEqual(
            await page
              .locator('.journal-shell--collection')
              .evaluate((element) => getComputedStyle(element).backgroundColor),
            'rgb(255, 255, 255)',
          )
      }
      await screenshot(page, `${viewport.width}-login-dark`)
      await page.getByRole('link', { name: '返回博客', exact: true }).click()
      await expect(page).toHaveURL(`${base}/blog`)
      checks.push(
        `${viewport.width}: mobile menu, reading settings, dark routes and reduced motion`,
      )
      await context.close()
      await fixturePages(browser, viewport)
    }

    const customContext = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      reducedMotion: 'reduce',
    })
    const customPage = await customContext.newPage()
    observe(customPage)
    const custom =
      '## 作者自定义章节\n\n**这是作者自己的内容**，保留 E:\\demo 与 React 19 作为写作示例。\n\n- 自定义列表项\n\n```text\n保留代码与换行\n第二行\n```'
    await customPage.route('**/api/settings', async (route) => {
      const response = await route.fetch()
      const body = await response.json()
      body.data = { ...body.data, about_md: custom }
      await route.fulfill({ response, json: body })
    })
    await open(customPage, 'about')
    const markdown = customPage.locator('.about-story .markdown')
    await expect(markdown.getByRole('heading', { name: '作者自定义章节' })).toBeVisible()
    await expect(markdown.locator('strong')).toHaveText('这是作者自己的内容')
    await expect(markdown.locator('li')).toHaveText('自定义列表项')
    await expect(markdown.locator('pre code')).toHaveText('保留代码与换行\n第二行\n')
    await expect(markdown).toContainText('E:\\demo 与 React 19')
    checks.push('custom About Markdown is preserved, including authored paths and stack examples')
    await customContext.close()

    const shortContext = await browser.newContext({
      viewport: { width: 640, height: 320 },
      reducedMotion: 'reduce',
      colorScheme: 'light',
    })
    const shortPage = await shortContext.newPage()
    observe(shortPage)
    for (const route of routes) {
      await open(shortPage, route)
      await noOverflow(shortPage)
    }
    const submit = shortPage.getByRole('button', { name: '登录', exact: true })
    await submit.scrollIntoViewIfNeeded()
    await expect(submit).toBeVisible()
    const returnLink = shortPage.getByRole('link', { name: '返回博客', exact: true })
    await returnLink.scrollIntoViewIfNeeded()
    await expect(returnLink).toBeVisible()
    await screenshot(shortPage, '640-login-short')
    await returnLink.click()
    await expect(shortPage).toHaveURL(`${base}/blog`)
    checks.push('640×320 all routes fit horizontally and login controls can scroll into view')
    await shortContext.close()
    assert.deepEqual(errors, [], 'no JavaScript errors or unexpected same-origin failures')
    console.log(JSON.stringify({ base, passed: checks.length, checks }, null, 2))
  } finally {
    await browser.close()
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
