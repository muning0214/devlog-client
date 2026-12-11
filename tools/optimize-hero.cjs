const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../node_modules/@playwright/test');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
  try {
    const page = await browser.newPage();
    const source = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '../public/images/landscape.png');
    if (!source.endsWith('.png')) throw new Error('Expected a PNG source');
    const data = await page.evaluate(async (png) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
      const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      return canvas.toDataURL('image/webp', 0.87).split(',')[1];
    }, fs.readFileSync(source).toString('base64'));
    const output = source.replace('.png', '.webp'); fs.writeFileSync(output, Buffer.from(data, 'base64'));
    console.log('Hero WebP:', fs.statSync(output).size, 'bytes');
  } finally { await browser.close(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
