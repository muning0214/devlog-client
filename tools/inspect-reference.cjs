const { chromium } = require('../node_modules/playwright');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const out = path.resolve(__dirname, '../../.artifacts');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    await page.goto('https://poetize.cn/', { waitUntil: 'networkidle', timeout: 60000 }).catch(async () => {});
    await page.getByText('稍后', { exact: true }).click({ timeout: 3000 }).catch(() => {});
    for (const close of await page.locator('.el-dialog__headerbtn').all()) {
      if (await close.isVisible()) await close.click().catch(() => {});
    }
    await page.screenshot({ path: path.join(out, 'reference-home.png'), fullPage: false });
    console.log(await page.locator('body').innerText());
    console.log(JSON.stringify(await page.locator('a').evaluateAll(els => els.map(el => ({text:el.innerText, href:el.getAttribute('href')})).filter(x=>x.text))));
    await page.evaluate(() => window.scrollTo(0, window.innerHeight));
    await page.screenshot({ path: path.join(out, 'reference-content.png'), fullPage: false });
  } finally { await browser.close(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
