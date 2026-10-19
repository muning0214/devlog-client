process.chdir(require('node:path').resolve(__dirname, '../..'));
require('node:fs').mkdirSync('.artifacts', { recursive: true });
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {chromium}=require('../node_modules/@playwright/test');
const base='http://127.0.0.1:5174';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const errors=[]; let checks=0;
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},locale:'zh-CN'});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto(base);await page.waitForLoadState('networkidle');
  await page.screenshot({path:'.artifacts/home-desktop.png',fullPage:true});
  await page.screenshot({path:'.artifacts/home-preview.png'});
  assert.ok(await page.locator('.article-card, .journal-card').count());checks++;
  for(const route of ['/articles','/archives','/categories','/tags','/moments','/links','/about']){
   await page.goto(base+route);await page.waitForLoadState('networkidle');
   assert.ok(!(await page.locator('body').innerText()).includes('请求失败'));checks++;
  }
  const result=JSON.parse(fs.readFileSync('.artifacts/api-results.json','utf8'));
  await page.goto(base+'/article/'+result.articleSlug);await page.waitForLoadState('networkidle');
  assert.ok((await page.locator('body').innerText()).includes('很喜欢这里的山水'));checks++;
  await page.screenshot({path:'.artifacts/article-desktop.png',fullPage:true});
  await page.goto(base+'/login');await page.getByLabel('邮箱',{exact:true}).fill('admin@devlog.local');
  await page.getByLabel('密码',{exact:true}).fill('admin123');await page.getByRole('button',{name:'登录',exact:true}).click();
  await page.waitForURL('**/admin/dashboard');await page.waitForLoadState('networkidle');checks++;
  await page.screenshot({path:'.artifacts/admin-desktop.png',fullPage:true});
  for(const section of ['categories','tags','comments','links','moments']){
   await page.goto(base+'/admin/manage/'+section);await page.waitForLoadState('networkidle');
   assert.ok(!(await page.locator('body').innerText()).includes('请求失败'));checks++;
  }
  await page.goto(base+'/admin/manage/categories');await page.getByRole('button',{name:'新增分类'}).click();
  await page.getByLabel('分类名称').fill('浏览器验证');await page.getByLabel('链接标识').fill('browser-'+Date.now());
  await page.getByRole('button',{name:'保存',exact:true}).click();await page.waitForSelector('.ant-modal',{state:'hidden'});
  assert.ok((await page.locator('body').innerText()).includes('浏览器验证'));checks++;
  await page.goto(base+'/admin/settings');await page.waitForLoadState('networkidle');await page.screenshot({path:'.artifacts/settings-desktop.png',fullPage:true});
  await page.goto(base+'/admin/article/edit');await page.waitForLoadState('networkidle');
  const storyTitle='浏览器创作验证 '+Date.now();
  await page.getByPlaceholder('文章标题…').fill(storyTitle);
  await page.getByPlaceholder('用 Markdown 写正文…').fill('# 写下日常\n\n这篇文章由真实浏览器完成草稿保存与发布验证。');
  await page.getByRole('button',{name:'存为草稿',exact:true}).click();
  await page.waitForURL(/\/admin\/article\/edit\/\d+$/);await page.waitForLoadState('networkidle');
  assert.equal(await page.getByPlaceholder('文章标题…').inputValue(),storyTitle);checks++;
  await page.getByRole('button',{name:'发布',exact:true}).click();await page.waitForLoadState('networkidle');
  await page.waitForFunction(()=>document.body.innerText.includes('已发布'));checks++;
  await page.getByPlaceholder('文章标题…').fill(storyTitle+' 未保存');
  await page.getByRole('link',{name:'返回工作台',exact:true}).click();
  await page.getByRole('button',{name:'继续编辑',exact:true}).click();
  assert.ok(page.url().includes('/article/edit/'));checks++;
  await page.getByRole('button',{name:'存为草稿',exact:true}).click();await page.waitForLoadState('networkidle');
  await page.screenshot({path:'.artifacts/editor-desktop.png',fullPage:true});checks++;
  const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,locale:'zh-CN'});
  const phone=await mobile.newPage();phone.on('pageerror',e=>errors.push(e.message));
  for(const route of ['/','/articles','/archives','/article/'+result.articleSlug,'/login']){
   await phone.goto(base+route);await phone.waitForLoadState('networkidle');
   const overflow=await phone.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
   assert.equal(overflow,false,'Mobile overflow '+route);checks++;
   if(route==='/')await phone.screenshot({path:'.artifacts/home-mobile.png',fullPage:true});
  }
  await phone.goto(base);await phone.getByRole('button',{name:'展开导航'}).click();
  await phone.getByRole('navigation').getByRole('link',{name:'归档'}).click();await phone.waitForURL('**/archives');checks++;
  await phone.getByRole('button',{name:'切换深色'}).click();await phone.screenshot({path:'.artifacts/dark-mobile.png',fullPage:true});checks++;
  assert.deepEqual(errors,[],'Browser runtime errors');checks++;
  fs.writeFileSync('.artifacts/browser-results.json',JSON.stringify({checks,errors},null,2));console.log(`${checks} browser checks passed`);
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
