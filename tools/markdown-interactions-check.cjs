const assert = require('node:assert/strict')
const { chromium } = require('@playwright/test')
// Run against a Vite development server. All article data is intercepted; no database writes.
const base = (process.env.DEVLOG_URL || 'http://127.0.0.1:5186/devlog').replace(/\/$/, '')
const source = 'const value = "中文"\nconsole.log(value)\n'
const markdown =
  '# 第一节\n\n[![第一张](/images/landscape.webp)](https://example.test/no-navigation)\n\n![第二张](/images/reading-sea.webp)\n\n```js\n' +
  source +
  '```\n\n## 第二节\n\n结束。'
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  })
  const checks = []
  try {
    for (const viewport of [
      { width: 1440, height: 1000 },
      { width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({ viewport, hasTouch: viewport.width < 600 })
      const errors = []
      page.on('pageerror', (error) => errors.push(error.stack || error.message))
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async () => {
              throw new Error('denied')
            },
          },
        })
        window.copyFallbacks = []
        document.execCommand = () => {
          window.copyFallbacks.push(document.activeElement.value)
          return !window.copyShouldFail
        }
      })
      await page.route('**/api/articles/markdown-fixture**', (route) => {
        const url = new URL(route.request().url())
        const data = url.pathname.endsWith('/markdown-fixture')
          ? {
              id: 987,
              slug: 'markdown-fixture',
              title: 'Markdown 交互验证',
              content: markdown,
              status: 'published',
              tags: ['js'],
              author_name: '测试作者',
              views: 12,
              allow_comments: false,
              published_at: '2026-12-11T10:00:00',
            }
          : url.pathname.endsWith('/neighbours')
            ? { prev: null, next: null }
            : url.pathname.endsWith('/comments')
              ? { list: [], total: 0, total_pages: 1 }
              : []
        return route.fulfill({ json: { code: 200, data } })
      })
      await page.goto(base + '/article/markdown-fixture')
      await page.locator('.markdown pre code').waitFor()
      const block = page.locator('.code-block').first()
      const expected = await block.locator('code').textContent()
      assert.equal(expected, source)
      await block.locator('.code-block__toggle').click()
      assert.equal(await block.locator('pre').isHidden(), true)
      assert.equal(
        await block.locator('.code-block__toggle').getAttribute('aria-expanded'),
        'false',
      )
      await block.locator('.code-block__copy').click()
      await page.waitForFunction(
        () => document.querySelector('.code-block__copy').textContent === '已复制',
      )
      assert.deepEqual(await page.evaluate(() => window.copyFallbacks), [source])
      await page.evaluate(() => {
        window.copyShouldFail = true
      })
      await block.locator('.code-block__copy').click()
      await page.waitForFunction(
        () => document.querySelector('.code-block__copy').textContent === '复制失败',
      )
      await block.locator('.code-block__toggle').click()
      assert.equal(await block.locator('pre').isVisible(), true)
      await page.evaluate(
        async (path) => {
          const { decorateCodeBlocks } = await import(path + 'src/utils/markdown.js')
          decorateCodeBlocks(document.querySelector('.markdown'))
          decorateCodeBlocks(document.querySelector('.markdown'))
        },
        new URL(base + '/').pathname,
      )
      assert.equal(await page.locator('.code-block').count(), 1)
      assert.equal(await page.locator('.code-block .code-block').count(), 0)
      checks.push(viewport.width + ' collapse + exact copy fallback + failure + repeat apply')

      await page.evaluate(() => {
        document.body.style.overflow = 'auto'
        document.body.style.paddingRight = '7px'
      })
      const image = page.locator('.markdown img').first()
      await image.focus()
      const href = page.url()
      await image.press('Enter')
      const dialog = page.getByRole('dialog', { name: '文章图片预览' })
      await dialog.waitFor()
      assert.equal(page.url(), href)
      assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden')
      await dialog.getByRole('button', { name: '放大图片' }).click()
      assert.equal(await dialog.getByRole('button', { name: '复位图片' }).textContent(), '125%')
      const stage = dialog.locator('.image-lightbox__stage')
      const box = await stage.boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width / 2 + 35, box.y + box.height / 2 + 30)
      await page.mouse.up()
      assert.match(await stage.locator('img').getAttribute('style'), /translate\(35px, 30px\)/)
      await page.keyboard.press('0')
      assert.equal(await dialog.getByRole('button', { name: '复位图片' }).textContent(), '100%')
      await page.keyboard.press('ArrowRight')
      assert.equal(await dialog.locator('.image-lightbox__caption').textContent(), '第二张')
      if (viewport.width < 600) {
        const client = await page.context().newCDPSession(page)
        const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: point.x + 95, y: point.y }],
        })
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await client.detach()
      } else {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.mouse.down()
        await page.mouse.move(box.x + box.width / 2 + 95, box.y + box.height / 2)
        await page.mouse.up()
      }
      assert.equal(await dialog.locator('.image-lightbox__caption').textContent(), '第一张')
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
      assert.equal(await image.evaluate((el) => el === document.activeElement), true)
      assert.deepEqual(
        await page.evaluate(() => [document.body.style.overflow, document.body.style.paddingRight]),
        ['auto', '7px'],
      )
      checks.push(
        viewport.width +
          ' linked image interception + focus + zoom/drag/reset + keys/swipe + scroll restore',
      )
      await image.click()
      await dialog.waitFor()
      const close = dialog.getByRole('button', { name: '关闭图片预览' })
      const last = dialog.locator('button').last()
      await last.focus()
      await page.keyboard.press('Tab')
      assert.equal(
        await dialog
          .getByRole('button', { name: '缩小图片' })
          .evaluate((el) => el === document.activeElement),
        false,
      )
      assert.equal(
        await dialog
          .getByRole('button', { name: '复位图片' })
          .evaluate((el) => el === document.activeElement),
        true,
      )
      await page.keyboard.press('Shift+Tab')
      assert.equal(await last.evaluate((el) => el === document.activeElement), true)
      await close.click()
      await dialog.waitFor({ state: 'hidden' })
      assert.equal(errors.length, 0, errors.join('\n'))
      checks.push(viewport.width + ' focus trap + close button + no JS errors')
      await page.close()
    }
    console.log(JSON.stringify({ passed: checks.length, checks }, null, 2))
  } finally {
    await browser.close()
  }
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
