process.chdir(require('node:path').resolve(__dirname, '../..'));
require('node:fs').mkdirSync('.artifacts', { recursive: true });
const {chromium}=require('../node_modules/@playwright/test');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.goto('https://poetize.cn/',{waitUntil:'networkidle',timeout:60000}).catch(()=>{});
 await page.getByText('稍后',{exact:true}).click({timeout:1500}).catch(()=>{});
 await page.screenshot({path:'.artifacts/reference-search-before.png'});
 const close=page.locator('.el-dialog__headerbtn, .close-btn, .close-button, .daily-quote-close');
 for(const el of await close.all())if(await el.isVisible())await el.click().catch(()=>{});
 const target=page.locator('[class*="search"]').filter({visible:true}).first();
 if(await target.count())await target.click({force:true});
 await page.waitForTimeout(800);
 await page.screenshot({path:'.artifacts/reference-search.png'});
 const input=page.getByPlaceholder('搜索文章');await input.click();await input.fill('poetize');
 await input.press('Enter');
 await page.locator('.ais-SearchBox-submit svg').click();
 await page.waitForTimeout(1800);
 await page.screenshot({path:'.artifacts/reference-search-results.png'});
 console.log('URL',page.url());
 console.log('SEARCH DOM',await input.evaluate(e=>e.parentElement.outerHTML));
 console.log('COMPONENT',await input.evaluate(e=>{const found=[];while(e){if(e.__vue__)found.push({name:e.__vue__.$options.name,methods:Object.keys(e.__vue__.$options.methods||{}).filter(n=>/search/i.test(n)).map(n=>({name:n,code:String(e.__vue__.$options.methods[n])}))});e=e.parentElement}return found}));
 for(const resultPage of page.context().pages()){
 if(resultPage===page)continue;
 await resultPage.waitForLoadState('networkidle',{timeout:15000}).catch(()=>{});
 console.log('POPUP',resultPage.url(),(await resultPage.locator('body').innerText()).slice(0,4000));
 await resultPage.screenshot({path:'.artifacts/reference-search-popup.png'});
 }
 console.log('SEARCH',await page.locator('[class*="search"],[class*="Search"],[class*="Hits"]').evaluateAll(els=>els.map(e=>({cls:e.className,text:e.innerText?.slice(0,1300)})).slice(0,40)));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
