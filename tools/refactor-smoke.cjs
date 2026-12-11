// Read-only browser checks against a running deployment. No test content is created.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { chromium } = require('@playwright/test')
const base = (process.env.DEVLOG_URL || 'http://127.0.0.1:5174').replace(/\/$/, '')
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined })
  const failures = []
  const checks = []
  fs.mkdirSync('.artifacts', { recursive: true })
  try {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport })
      page.on('pageerror', error => failures.push(error.message))
      page.on('response', response => {
        if (response.url().startsWith(base) && response.status() >= 400) failures.push(`${response.status()} ${response.url()}`)
      })
      for (const route of ['/', '/nav', '/blog', '/articles', '/archives', '/about', '/login']) {
        await page.goto(base + route)
        await page.waitForLoadState('networkidle')
        assert.ok(!(await page.locator('body').innerText()).includes('请求失败'))
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `overflow ${route} at ${viewport.width}`)
        if (route === '/') {
          assert.ok(await page.locator('.portal-time time').isVisible())
          assert.match(await page.locator('.portal-time time').innerText(), /^\d{2}:\d{2}$/)
          const instant = await page.locator('.portal-time time').getAttribute('datetime')
          await page.waitForFunction(previous => document.querySelector('.portal-time time')?.getAttribute('datetime') !== previous, instant)
          await page.screenshot({ path: `.artifacts/portal-${viewport.width}.png`, fullPage: true })
          if (viewport.width < 760) {
            await page.getByRole('button', { name: '展开首页导航' }).click()
            assert.equal(await page.getByRole('button', { name: '展开首页导航' }).getAttribute('aria-expanded'), 'true')
            assert.ok(await page.getByRole('navigation', { name: '首页导航' }).isVisible())
          }
          await page.getByRole('link', { name: '开始阅读' }).click()
          await page.waitForURL(base + '/blog')
          await page.waitForLoadState('networkidle')
          await page.locator('.journal-card').first().waitFor()
          assert.ok(await page.locator('.journal-card').count() > 0)
          checks.push(`${viewport.width} portal clock + navigation`)
        }
        if (route === '/blog') {
          await page.locator('.journal-card').first().waitFor()
          assert.ok(await page.locator('.journal-card').count() > 0)
          await page.screenshot({ path: `.artifacts/refactor-${viewport.width}.png`, fullPage: true })
          await page.getByRole('link', { name: '开始阅读' }).click()
          await page.waitForURL(base + '/articles')
        }
        checks.push(`${viewport.width} ${route}`)
      }
      const api = await page.request.get(base + '/api/articles?size=3&status=draft&authorId=999')
      const data = await api.json()
      assert.equal(data.code, 200)
      assert.ok(data.data.list.length > 0)
      assert.ok(data.data.list.every(article => article.status === 'published'))
      const slug = data.data.list[0].slug
      await page.goto(base + '/')
      await page.getByRole('searchbox', { name: '搜索站内文章' }).fill(data.data.list[0].title.slice(0, 6))
      await page.getByRole('button', { name: '搜索站内文章', exact: true }).click()
      await page.waitForURL(/\/articles\?q=/)
      await page.waitForLoadState('networkidle')
      await page.locator('.search-results-list article').first().waitFor()
      assert.ok(await page.locator('.search-results-list article').count() > 0)
      checks.push(`${viewport.width} portal real search`)
      await page.goto(base + '/')
      await page.getByRole('searchbox', { name: '搜索站内文章' }).fill('zzzxqv_no_results_20261211')
      await page.getByRole('button', { name: '搜索站内文章', exact: true }).click()
      await page.waitForURL(/\/articles\?q=/)
      await page.waitForLoadState('networkidle')
      await page.getByText('没有找到与“zzzxqv_no_results_20261211”相关的文章', { exact: true }).waitFor()
      await page.getByRole('link', { name: '清除条件，浏览全部文章' }).click()
      await page.waitForURL(base + '/articles')
      await page.waitForLoadState('networkidle')
      await page.locator('.journal-card').first().waitFor()
      assert.ok(await page.locator('.journal-card').count() > 0)
      checks.push(`${viewport.width} empty search + recovery`)
      const categories = await (await page.request.get(base + '/api/categories')).json()
      const category = categories.data.find(item => item.article_count > 0)
      if (category) {
        await page.getByRole('navigation', { name: '筛选文章分类' }).getByRole('button', { name: new RegExp(category.name) }).click()
        await page.waitForURL(url => url.searchParams.get('category') === category.slug)
        await page.waitForLoadState('networkidle')
        await page.locator('.journal-card').first().waitFor()
        assert.ok(await page.locator('.filter-caption').innerText().then(text => text.includes(category.name)))
        assert.ok(await page.locator('.journal-card').count() > 0)
        checks.push(`${viewport.width} category filter`)
      }
      await page.goto(base + '/article/' + encodeURIComponent(slug))
      await page.waitForLoadState('networkidle')
      assert.ok(await page.locator('h1').count() > 0)
      checks.push(`${viewport.width} article detail + public permissions`)
      if (process.env.DEVLOG_ADMIN_PASSWORD) {
        await page.goto(base + '/login')
        await page.getByLabel('邮箱', { exact: true }).fill(process.env.DEVLOG_ADMIN_EMAIL || 'admin@devlog.local')
        await page.getByLabel('密码', { exact: true }).fill(process.env.DEVLOG_ADMIN_PASSWORD)
        await page.getByRole('button', { name: '登录', exact: true }).click()
        await page.waitForURL(base + '/admin/dashboard')
        await page.waitForLoadState('networkidle')
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
        await page.screenshot({ path: `.artifacts/refactor-admin-${viewport.width}.png`, fullPage: true })
        for (const route of ['/admin/article/edit', '/admin/settings']) {
          await page.goto(base + route)
          await page.waitForLoadState('networkidle')
          assert.ok(!(await page.locator('body').innerText()).includes('请求失败'))
        }
        checks.push(`${viewport.width} admin login + editor + settings`)
      }
      await page.close()
    }
    assert.deepEqual(failures, [])
    console.log(JSON.stringify({ passed: checks.length, checks }, null, 2))
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
