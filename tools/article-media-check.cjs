// Read-only checks of the archived images and their article rendering.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { chromium, expect } = require('@playwright/test')

const manifest = JSON.parse(
  fs
    .readFileSync(path.resolve(__dirname, '../content/media-manifest-20261211.json'), 'utf8')
    .replace(/^\uFEFF/, ''),
)
const base = (process.env.DEVLOG_URL || 'http://127.0.0.1:5174').replace(/\/$/, '')
const baseUrl = new URL(base)
assert.ok(
  ['http:', 'https:'].includes(baseUrl.protocol) &&
    !baseUrl.username &&
    !baseUrl.password &&
    !baseUrl.search &&
    !baseUrl.hash,
  'safe HTTP base URL',
)
const urlFor = (asset) => `${base}/uploads/${asset.path}`
const errors = []
const checks = []

;(async () => {
  // Validate the HTTP bytes independently of browser image decoding and caching.
  for (const asset of manifest.assets) {
    const response = await fetch(urlFor(asset), {
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    })
    assert.equal(response.status, 200, `HTTP asset: ${asset.path}`)
    assert.match(response.headers.get('content-type') || '', /^image\/png(?:;|$)/i)
    const bytes = Buffer.from(await response.arrayBuffer())
    assert.equal(bytes.length, asset.size_bytes, `HTTP size: ${asset.path}`)
    assert.equal(
      crypto.createHash('sha256').update(bytes).digest('hex'),
      asset.sha256,
      `HTTP bytes: ${asset.path}`,
    )
  }
  checks.push(
    `${manifest.assets.length} same-origin HTTP images have exact source size and SHA-256`,
  )
  fs.mkdirSync(path.resolve('.artifacts'), { recursive: true })
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  })
  try {
    for (const viewport of [
      { width: 1440, height: 1000 },
      { width: 390, height: 844 },
    ]) {
      const context = await browser.newContext({
        viewport,
        hasTouch: viewport.width < 600,
        reducedMotion: 'reduce',
      })
      const page = await context.newPage()
      page.on('pageerror', (error) => errors.push(`${viewport.width}: ${error.message}`))
      page.on('response', (response) => {
        if (new URL(response.url()).origin === baseUrl.origin && response.status() >= 400)
          errors.push(`${response.status()} ${response.url()}`)
      })
      page.on('request', (request) => {
        if (
          request.resourceType() === 'image' &&
          /^https?:/i.test(request.url()) &&
          new URL(request.url()).origin !== baseUrl.origin
        )
          errors.push(`Unexpected external image ${request.url()}`)
      })
      for (const article of manifest.articles) {
        const assets = manifest.assets.filter((asset) => asset.article_slug === article.slug)
        await page.goto(`${base}/article/${article.slug}`, { waitUntil: 'domcontentloaded' })
        await page.locator('.article-hero h1').waitFor()
        const markdown = page.locator('.markdown')
        await expect(markdown).toBeVisible()
        const body = await markdown.innerText()
        assert.ok(
          !body.includes('截图待补') && !body.includes('{{IMG'),
          'no unresolved image placeholders',
        )
        const images = markdown.locator('img')
        assert.equal(
          await images.count(),
          assets.length,
          'every reviewed image appears exactly once',
        )
        const expectedUrls = new Map(assets.map((asset) => [urlFor(asset), asset]))
        for (const image of await images.all()) {
          const source = await image.evaluate((el) => el.src)
          const asset = expectedUrls.get(source)
          assert.ok(asset, `same-origin reviewed image URL: ${source}`)
          assert.equal(new URL(source).origin, baseUrl.origin)
          assert.ok(!source.includes('csdnimg.cn'))
          await image.scrollIntoViewIfNeeded()
          await expect
            .poll(
              () =>
                image.evaluate((el) => el.complete && el.naturalWidth > 0 && el.naturalHeight > 0),
              { timeout: 20000 },
            )
            .toBe(true)
          const dimensions = await image.evaluate((el) => [el.naturalWidth, el.naturalHeight])
          assert.deepEqual(
            dimensions,
            [asset.width, asset.height],
            'decoded dimensions match the archived original',
          )
          expectedUrls.delete(source)
        }
        assert.equal(expectedUrls.size, 0)
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          'article images do not create horizontal overflow',
        )
        checks.push(
          `${viewport.width} ${article.slug}: ${assets.length} local images lazy-load with original dimensions`,
        )

        // Exercise the actual preview using stored source URLs, including returning focus.
        const first = images.first()
        const firstSrc = await first.evaluate((el) => el.src)
        await first.click()
        const preview = page.getByRole('dialog', { name: '文章图片预览' })
        await expect(preview).toBeVisible()
        await expect(preview.locator('.image-lightbox__stage img')).toHaveAttribute('src', firstSrc)
        if (assets.length > 1) {
          const secondSrc = await images.nth(1).evaluate((el) => el.src)
          await preview.getByRole('button', { name: '下一张图片', exact: true }).click()
          await expect(preview.locator('.image-lightbox__stage img')).toHaveAttribute(
            'src',
            secondSrc,
          )
          await preview.getByRole('button', { name: '上一张图片', exact: true }).click()
          await expect(preview.locator('.image-lightbox__stage img')).toHaveAttribute(
            'src',
            firstSrc,
          )
        }
        await page.screenshot({
          path: path.resolve(
            `.artifacts/article-media-preview-${article.slug}-${viewport.width}.png`,
          ),
        })
        await page.keyboard.press('Escape')
        await expect(preview).toHaveCount(0)
        assert.equal(
          await first.evaluate((el) => el === document.activeElement),
          true,
          'closing preview restores the original image focus',
        )
        await page.screenshot({
          path: path.resolve(`.artifacts/article-media-${article.slug}-${viewport.width}.png`),
        })
        checks.push(
          `${viewport.width} ${article.slug}: preview changes stored images and restores focus on close`,
        )
      }
      await context.close()
    }
    assert.deepEqual(
      errors,
      [],
      'no uncaught JS errors, failed same-origin requests or external image requests',
    )
    checks.push('no JavaScript errors, failed same-origin responses or external image requests')
    console.log(JSON.stringify({ base, passed: checks.length, checks }, null, 2))
  } finally {
    await browser.close()
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
