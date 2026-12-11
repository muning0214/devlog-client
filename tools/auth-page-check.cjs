// Registration and GitHub authorization are always browser fixtures. Real login is opt-in.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium, expect } = require('@playwright/test')

const base = (process.env.DEVLOG_URL || 'http://127.0.0.1:5174').replace(/\/+$/, '')
const target = new URL(base)
assert.ok(
  ['http:', 'https:'].includes(target.protocol) &&
    !target.username &&
    !target.password &&
    !target.search &&
    !target.hash,
  'safe HTTP base URL',
)
const output = path.resolve(__dirname, '../.artifacts')
fs.mkdirSync(output, { recursive: true })
const checks = []
const errors = []
const registrationUnavailable = (route) =>
  route.fulfill({
    status: 403,
    json: { code: 403, message: '本站暂未开放注册' },
  })
async function guardSideEffects(page, registration = registrationUnavailable) {
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/api/auth/register', registration)
  await page.route('**/api/auth/github/authorize', (route) =>
    route.fulfill({
      status: 503,
      json: { code: 503, message: '授权服务暂时不可用' },
    }),
  )
}

;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  })
  try {
    for (const viewport of [
      { width: 1440, height: 1000 },
      { width: 390, height: 844 },
      { width: 640, height: 320 },
    ]) {
      const page = await browser.newPage({ viewport })
      let intercepted = 0
      await guardSideEffects(page, (route) => {
        intercepted++
        return registrationUnavailable(route)
      })
      await page.route('**/api/auth/login', (route) => {
        intercepted++
        return route.fulfill({ status: 401, json: { code: 401, message: '邮箱或密码错误' } })
      })
      await page.goto(base + '/login')
      await page.locator('.auth-card').waitFor()
      await expect
        .poll(() => page.locator('.auth-wallpaper img').evaluate((el) => el.naturalWidth))
        .toBeGreaterThan(0)
      assert.equal(await page.locator('.login-aside,.login-page,.login-card').count(), 0)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      await page.screenshot({
        path: path.join(output, `auth-page-${viewport.width}.png`),
        fullPage: true,
      })
      checks.push(`${viewport.width} illustration + centered card + no overflow`)

      await page.getByRole('button', { name: '登录', exact: true }).click()
      await expect(page.getByText('请输入邮箱', { exact: true })).toBeVisible()
      assert.equal(intercepted, 0)
      await page.getByRole('tab', { name: '注册账号' }).click()
      await page.getByLabel('邮箱', { exact: true }).fill('auth-layout@example.test')
      await page.getByLabel('密码', { exact: true }).fill('password-123')
      await page.getByLabel('确认密码', { exact: true }).fill('different-123')
      await page.getByRole('button', { name: '注册并登录', exact: true }).click()
      await expect(page.getByRole('alert')).toHaveText('两次输入的密码不一致')
      assert.equal(intercepted, 0)
      await page.getByLabel('确认密码', { exact: true }).fill('password-123')
      await page.getByRole('button', { name: '注册并登录', exact: true }).click()
      await expect(page.getByRole('alert')).toHaveText('本站暂未开放注册')
      assert.equal(intercepted, 1)
      checks.push(
        `${viewport.width} validation + password mismatch + registration restriction fixture`,
      )

      await page.getByRole('tab', { name: '密码登录' }).click()
      await expect(page.getByLabel('邮箱', { exact: true })).toHaveValue('auth-layout@example.test')
      await expect(page.getByLabel('密码', { exact: true })).toHaveValue('')
      await page.getByLabel('密码', { exact: true }).fill('password-123')
      await page.getByLabel('密码', { exact: true }).press('Enter')
      await expect(page.getByRole('alert')).toHaveText('邮箱或密码错误')
      assert.equal(intercepted, 2)
      checks.push(`${viewport.width} secret reset + Enter submit + failed login fixture`)

      await page.getByRole('button', { name: '切换深色' }).click()
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
      assert.equal(
        await page
          .locator('.auth-page')
          .evaluate((el) => getComputedStyle(el).getPropertyValue('--auth-panel').trim()),
        '#1e2733ed',
      )
      await page.screenshot({
        path: path.join(output, `auth-page-dark-${viewport.width}.png`),
        fullPage: true,
      })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(page.locator('.auth-petals')).toBeHidden()
      checks.push(`${viewport.width} actual dark colors + reduced motion`)
      await page.close()
    }

    const pref = await browser.newPage({ viewport: { width: 390, height: 844 } })
    await guardSideEffects(pref)
    await pref.addInitScript(() =>
      localStorage.setItem('devlog-portal-preferences-v1', JSON.stringify({ petals: false })),
    )
    await pref.goto(base + '/login')
    await expect(pref.locator('.auth-petals')).toHaveCount(0)
    const tab = pref.getByRole('tab', { name: '密码登录' })
    await tab.focus()
    await pref.keyboard.press('ArrowRight')
    await expect(pref.getByRole('tab', { name: '注册账号' })).toBeFocused()
    await pref.keyboard.press('Home')
    await expect(tab).toBeFocused()
    checks.push('saved petals preference + keyboard tabs')
    await pref.close()

    const github = await browser.newPage()
    await guardSideEffects(github)
    await github.route('**/api/auth/github/enabled', (route) =>
      route.fulfill({ json: { code: 200, data: true } }),
    )
    await github.goto(base + '/login')
    await github.getByRole('button', { name: '使用 GitHub 登录' }).click()
    await expect(github.getByRole('alert')).toHaveText('授权服务暂时不可用')
    await expect(github.getByRole('button', { name: '使用 GitHub 登录' })).toBeEnabled()
    checks.push('GitHub enabled + authorization failure recovery fixture')
    await github.close()

    if (process.env.DEVLOG_ADMIN_PASSWORD) {
      for (const requested of ['/articles', '//example.test/blocked']) {
        const page = await browser.newPage()
        await guardSideEffects(page)
        await page.goto(base + '/login?redirect=' + encodeURIComponent(requested))
        await page
          .getByLabel('邮箱', { exact: true })
          .fill(process.env.DEVLOG_ADMIN_EMAIL || 'admin@devlog.local')
        await page.getByLabel('密码', { exact: true }).fill(process.env.DEVLOG_ADMIN_PASSWORD)
        const completed = page.waitForResponse(
          (response) =>
            response.url() === base + '/api/auth/login' && response.request().method() === 'POST',
        )
        await page.getByRole('button', { name: '登录', exact: true }).click()
        const response = await completed
        assert.equal(response.status(), 200, 'opt-in login succeeds')
        const role = (await response.json()).data?.user?.role
        const expectedPath =
          requested === '/articles'
            ? '/articles'
            : ['ADMIN', 'AUTHOR'].includes(role)
              ? '/admin/dashboard'
              : '/admin/account'
        await page.waitForURL(
          (url) =>
            url.origin === target.origin &&
            url.pathname === target.pathname.replace(/\/$/, '') + expectedPath,
        )
        checks.push(
          requested === '/articles'
            ? 'opt-in real login + internal redirect'
            : 'opt-in real login rejects external redirect',
        )
        await page.close()
      }
    }
    assert.deepEqual(errors, [], 'no uncaught JavaScript errors')
    console.log(
      JSON.stringify(
        {
          base,
          passed: checks.length,
          realLogin: Boolean(process.env.DEVLOG_ADMIN_PASSWORD),
          checks,
        },
        null,
        2,
      ),
    )
  } finally {
    await browser.close()
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
