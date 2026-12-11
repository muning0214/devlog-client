// Read-only browser checks. Fixtures replace responses in this browser only.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium, expect } = require('@playwright/test')
const base = (process.env.DEVLOG_URL || 'http://127.0.0.1:5174').replace(/\/$/, '')
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined
const checks = []
const failures = []
const origin = new URL(base).origin
const articleUrl = (slug) => `${base}/article/${slug}`
const mainArticle = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../content/import-20261211.json'), 'utf8'),
).articles[0]
const mainSlug = mainArticle.slug
const importedSlug = 'deepseek-harness-custom-splash'
const closeDrawer = async (page) => {
  await page.locator('.ant-drawer-open .ant-drawer-close').click()
  await page.locator('.ant-drawer-open').waitFor({ state: 'hidden' })
}
const noOverflow = async (page) =>
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'no horizontal overflow',
  )
async function loaded(page, slug) {
  await page.goto(articleUrl(slug), { waitUntil: 'domcontentloaded' })
  await page.locator('.article-hero h1').waitFor()
  await page.locator('.markdown').waitFor()
  await page.waitForFunction(() => document.querySelector('.article-hero img')?.naturalWidth > 0)
}
;(async () => {
  fs.mkdirSync('.artifacts', { recursive: true })
  const browser = await chromium.launch({ executablePath })
  try {
    for (const viewport of [
      { width: 1440, height: 1000 },
      { width: 390, height: 844 },
    ]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce' })
      const page = await context.newPage()
      const expectedErrors = new Set()
      const detailGets = []
      page.on('pageerror', (error) => failures.push(`${viewport.width}: ${error.message}`))
      page.on('request', (req) => {
        if (req.method() === 'GET' && /\/api\/articles\/[^/?]+$/.test(req.url()))
          detailGets.push(req.url())
      })
      page.on('response', (response) => {
        if (
          new URL(response.url()).origin === origin &&
          response.status() >= 400 &&
          !expectedErrors.has(response.url())
        )
          failures.push(`${response.status()} ${response.url()}`)
      })
      await loaded(page, mainSlug)
      assert.equal(await page.locator('h1').count(), 1, 'only actual article title on detail')
      assert.equal(await page.locator('h1').innerText(), mainArticle.title)
      assert.equal(await page.locator('.journal-hero').count(), 0, 'generic layout hero removed')
      assert.equal(
        await page.locator('.article-hero').evaluate((el) => el.getBoundingClientRect().width),
        viewport.width,
      )
      assert.equal(
        await page.locator('.journal-header').evaluate((el) => getComputedStyle(el).position),
        'absolute',
      )
      assert.equal(
        await page
          .locator('.journal-header')
          .evaluate((el) => getComputedStyle(el).backgroundColor),
        'rgba(0, 0, 0, 0)',
      )
      await noOverflow(page)
      await page.screenshot({ path: `.artifacts/article-reading-cover-${viewport.width}.png` })
      checks.push(`${viewport.width} full-width article cover + title + transparent navigation`)

      const desktopToc = page.locator('.article-reading-sidebar .article-toc')
      if (viewport.width > 1100) {
        await expect(desktopToc).toBeVisible()
        const initialY = (await desktopToc.boundingBox()).y
        assert.ok(initialY > 220 && initialY < 280, 'TOC overlaps cover bottom')
        await page.getByRole('button', { name: '收起文章目录', exact: true }).click()
        await expect(desktopToc).toHaveCount(0)
        await page.getByRole('button', { name: '展开文章目录', exact: true }).click()
        await expect(desktopToc).toBeVisible()
      } else {
        await expect(desktopToc).toBeHidden()
        await page.getByRole('button', { name: '打开文章目录', exact: true }).click()
        await expect(page.locator('.ant-drawer-open .article-toc')).toBeVisible()
      }
      const tocScope = viewport.width > 1100 ? '.article-reading-sidebar' : '.ant-drawer-open'
      const targetLink = page.locator(`${tocScope} .article-toc__list a`).nth(2)
      const id = (await targetLink.getAttribute('href')).slice(1)
      const beforeUrl = page.url()
      await targetLink.click()
      await expect
        .poll(() =>
          page.locator(`#${id}`).evaluate((el) => Math.round(el.getBoundingClientRect().top)),
        )
        .toBeGreaterThanOrEqual(90)
      await expect
        .poll(() =>
          page.locator(`#${id}`).evaluate((el) => Math.round(el.getBoundingClientRect().top)),
        )
        .toBeLessThanOrEqual(115)
      assert.equal(page.url(), beforeUrl, 'TOC scroll leaves URL unchanged')
      if (viewport.width < 1100) await page.locator('.ant-drawer-open').waitFor({ state: 'hidden' })
      await expect(page.locator('.journal-header')).toHaveClass(/is-scrolled/)
      assert.equal(
        await page.locator('.journal-header').evaluate((el) => getComputedStyle(el).position),
        'fixed',
      )
      if (viewport.width > 1100) {
        await expect(page.locator(`.article-reading-sidebar a[href="#${id}"]`)).toHaveAttribute(
          'aria-current',
          'location',
        )
        assert.ok(
          Math.abs((await desktopToc.boundingBox()).y - 90) <= 2,
          'TOC sticks below fixed navigation',
        )
      }
      const manualId = await page.locator('.markdown h2, .markdown h3').nth(1).getAttribute('id')
      await page.locator(`#${manualId}`).evaluate((el) =>
        window.scrollTo({
          top: el.getBoundingClientRect().top + scrollY - 100,
          behavior: 'instant',
        }),
      )
      if (viewport.width < 1100)
        await page.getByRole('button', { name: '打开文章目录', exact: true }).click()
      await expect(page.locator(`${tocScope} a[href="#${manualId}"]`)).toHaveAttribute(
        'aria-current',
        'location',
      )
      if (viewport.width < 1100) await closeDrawer(page)
      await page.screenshot({ path: `.artifacts/article-reading-body-${viewport.width}.png` })
      checks.push(
        `${viewport.width} TOC toggle + target scroll + active tracking + sticky navigation`,
      )

      await page.getByRole('button', { name: '文章阅读设置', exact: true }).click()
      await page.locator('.ant-drawer-open button[data-theme-option="purple"]').click()
      await expect(page.locator('main > .article-reader')).toHaveAttribute(
        'data-reading-theme',
        'purple',
      )
      const purpleColor = await page
        .locator('.markdown h2')
        .first()
        .evaluate((el) => getComputedStyle(el).color)
      await page.locator('.ant-drawer-open button[data-theme-option="classic"]').click()
      assert.notEqual(
        await page
          .locator('.markdown h2')
          .first()
          .evaluate((el) => getComputedStyle(el).color),
        purpleColor,
        'themes change actual heading styles',
      )
      await page.locator('.ant-drawer-open button[data-theme-option="purple"]').click()
      await page.getByRole('combobox', { name: '正文字号' }).selectOption('20')
      await expect
        .poll(() => page.locator('.markdown').evaluate((el) => getComputedStyle(el).fontSize))
        .toBe('20px')
      await page.getByRole('checkbox', { name: '显示飘落花瓣' }).uncheck()
      await expect(page.locator('.reading-petals')).toHaveCount(0)
      await page.getByRole('button', { name: '切换深色', exact: true }).last().click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      await closeDrawer(page)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.locator('.markdown h2').first().waitFor()
      await expect(page.locator('main > .article-reader')).toHaveAttribute(
        'data-reading-theme',
        'purple',
      )
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      await expect(page.locator('.reading-petals')).toHaveCount(0)
      assert.equal(
        await page
          .locator('main > .article-reader')
          .evaluate((el) => el.style.getPropertyValue('--reading-font-size')),
        '20px',
      )
      await page.getByRole('button', { name: '文章阅读设置', exact: true }).click()
      assert.equal(await page.getByRole('combobox', { name: '正文字号' }).inputValue(), '20')
      await page.getByRole('button', { name: '切换浅色', exact: true }).last().click()
      await page.getByRole('checkbox', { name: '显示飘落花瓣' }).check()
      await closeDrawer(page)
      await noOverflow(page)
      checks.push(
        `${viewport.width} functional reading themes + font size + petals + dark preferences persist`,
      )

      await page.locator('.article__meta button').click()
      await expect
        .poll(() =>
          page
            .locator('#article-comments')
            .evaluate((el) => Math.round(el.getBoundingClientRect().top)),
        )
        .toBeLessThan(viewport.height - 100)
      await expect(page.locator('.comment-section h2')).toBeVisible()
      assert.equal(await page.locator('.article-progress-label').innerText(), '100%')
      checks.push(`${viewport.width} comment jump + body reading progress`)

      await page.screenshot({ path: `.artifacts/article-reading-${viewport.width}.png` })
      const neighbour = page.locator('.article-nav a').first()
      await neighbour.waitFor()
      const nextHref = await neighbour.getAttribute('href')
      const nextTitle = await neighbour.locator('.article-nav__title').innerText()
      const beforeCount = detailGets.length
      await neighbour.click()
      await page.waitForURL(origin + nextHref)
      await expect(page.locator('.article-hero h1')).toHaveText(nextTitle)
      await expect(page.locator('.markdown')).toBeVisible()
      assert.equal(
        detailGets.length - beforeCount,
        1,
        'SPA transition only requests article detail once',
      )
      assert.equal(await page.locator('.article-hero').count(), 1)
      checks.push(`${viewport.width} previous/next article real route + single detail request`)

      await loaded(page, importedSlug)
      assert.match(await page.locator('.article-hero h1').innerText(), /DeepSeek|Harness|启动/)
      await expect(page.locator('.markdown .code-block').first()).toBeVisible()
      assert.ok(
        await page
          .locator('.markdown')
          .innerText()
          .then((text) => text.length > 1000),
      )
      await noOverflow(page)
      checks.push(`${viewport.width} imported long Markdown + code blocks`)

      // Reuse a real response shape, replacing only the content for this browser request.
      const fixtureUrl = `${base}/api/articles/${mainSlug}`
      let fixture
      await page.route(fixtureUrl, async (route) => {
        const response = await route.fetch()
        fixture = await response.json()
        fixture.data.content = '这是一篇不含标题的短文。\n\n正文仍可正常阅读。'
        await route.fulfill({ response, json: fixture })
      })
      await loaded(page, mainSlug)
      if (viewport.width > 1100)
        await expect(page.locator('.article-reading-sidebar .article-toc__empty')).toBeVisible()
      else {
        await page.getByRole('button', { name: '打开文章目录', exact: true }).click()
        await expect(page.locator('.ant-drawer-open .article-toc__empty')).toBeVisible()
        await closeDrawer(page)
      }
      await page.unroute(fixtureUrl)
      checks.push(`${viewport.width} no-heading article has usable empty TOC`)

      const failureUrl = `${base}/api/articles/${mainSlug}`
      expectedErrors.add(failureUrl)
      await page.route(failureUrl, (route) =>
        route.fulfill({
          status: 500,
          contentType: 'application/json',
          json: { message: '浏览器测试：暂时不可用' },
        }),
      )
      await page.goto(articleUrl(mainSlug))
      await expect(page.getByRole('heading', { name: '加载失败', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: '重新加载', exact: true })).toBeVisible()
      await page.unroute(failureUrl)
      await page.getByRole('button', { name: '重新加载', exact: true }).click()
      await expect(page.locator('.article-hero h1')).toBeVisible()
      expectedErrors.delete(failureUrl)
      const absentSlug = 'article-reading-check-not-found'
      const absentUrl = `${base}/api/articles/${absentSlug}`
      expectedErrors.add(absentUrl)
      await page.route(absentUrl, (route) =>
        route.fulfill({
          status: 404,
          contentType: 'application/json',
          json: { message: '未找到' },
        }),
      )
      await page.goto(articleUrl(absentSlug))
      await expect(page.getByText('找不到这篇文章', { exact: true })).toBeVisible()
      await expect(page.getByRole('link', { name: '去文章列表看看' })).toBeVisible()
      await noOverflow(page)
      checks.push(`${viewport.width} API error retry recovery + 404 state`)
      await context.close()
    }
    const shortPage = await browser.newPage({
      viewport: { width: 640, height: 320 },
      reducedMotion: 'reduce',
    })
    await loaded(shortPage, mainSlug)
    await noOverflow(shortPage)
    await shortPage.getByRole('button', { name: '打开文章目录', exact: true }).click()
    await expect(shortPage.locator('.ant-drawer-open .article-toc')).toBeVisible()
    await noOverflow(shortPage)
    await closeDrawer(shortPage)
    await shortPage.screenshot({ path: '.artifacts/article-reading-short.png' })
    checks.push('640×320 short landscape article + usable TOC drawer')
    await shortPage.close()
    const motionPage = await browser.newPage({ viewport: { width: 390, height: 844 } })
    await loaded(motionPage, mainSlug)
    await motionPage.getByRole('button', { name: '打开文章目录', exact: true }).click()
    const motionLink = motionPage.locator('.ant-drawer-open .article-toc__list a').nth(2)
    const motionId = (await motionLink.getAttribute('href')).slice(1)
    await motionLink.click()
    await motionPage.locator('.ant-drawer-open').waitFor({ state: 'hidden' })
    await expect
      .poll(() =>
        motionPage
          .locator(`#${motionId}`)
          .evaluate((el) => Math.round(el.getBoundingClientRect().top)),
      )
      .toBeGreaterThanOrEqual(90)
    await expect
      .poll(() =>
        motionPage
          .locator(`#${motionId}`)
          .evaluate((el) => Math.round(el.getBoundingClientRect().top)),
      )
      .toBeLessThanOrEqual(115)
    assert.equal(new URL(motionPage.url()).hash, '')
    await noOverflow(motionPage)
    checks.push('390 normal-motion TOC drawer closes and smooth scroll reaches heading')
    await motionPage.close()
    assert.deepEqual(failures, [], 'no uncaught JavaScript or unexpected same-origin HTTP failures')
    console.log(JSON.stringify({ passed: checks.length, checks }, null, 2))
  } finally {
    await browser.close()
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
