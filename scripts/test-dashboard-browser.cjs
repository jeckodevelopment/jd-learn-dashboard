/* Browser regression for the real dashboard entry point, using committed source-linked snapshots. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');
const root = path.resolve(__dirname, '..');
(async()=>{
 const browser = await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1400,height:1000}}); const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('https://raw.githubusercontent.com/jeckodevelopment/jd-learn-dashboard/main/data/**',async route=>{
   const name=path.basename(new URL(route.request().url()).pathname),file=path.join(root,'data',name);
   if(fs.existsSync(file))await route.fulfill({status:200,contentType:'application/json',body:fs.readFileSync(file,'utf8')});else await route.fulfill({status:404,body:'{}'});
  });
  await page.goto(pathToFileURL(path.join(root,'web','index.html')).href);
  await page.waitForFunction(()=>document.getElementById('main').innerText.includes('100%'));
  // The actual product mark, local font declarations and theme tokens are shared with the documentation and landing.
  assert(await page.locator('.brand .symbol').evaluate(mark=>mark.complete && mark.naturalWidth>0),'JD Learn mark missing');
  assert(await page.evaluate(()=>getComputedStyle(document.body).fontFamily.includes('JD Open Sans')),'product typeface missing');
  assert(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()==='#5737cb'),'light palette drift');
  await page.locator('#theme').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()==='#c5afff'),'dark palette drift');
  await page.locator('#theme').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  await page.locator('[data-release="1.1.x"]').click();
  await page.waitForSelector('h1:has-text("Control Center 1.1.0")');
  const data=JSON.parse(fs.readFileSync(path.join(root,'data/release-1.1.0.json'),'utf8'));
  assert((await page.locator('#main').innerText()).includes('Sviluppo non avviato'));
  await page.locator('[data-page=development]').click();assert((await page.locator('#main').innerText()).includes(`${data.units.length} / ${data.units.length}`));
  await page.locator('[data-detail="CRE-01"]').click();await page.locator('#detail-mask').waitFor({state:'visible'}); assert((await page.locator('#detail-body').textContent()).includes('Prerequisiti'));await page.locator('#detail-close').click();
  await page.locator('[data-page=features]').click();assert((await page.locator('#main').innerText()).includes(`${data.requirements.length} / ${data.requirements.length}`));
  await page.locator('#next-priority').selectOption('P1');assert((await page.locator('#main').innerText()).includes(`${data.counts.optional.total} / ${data.requirements.length}`));
  await page.locator('[data-page=testing]').click();assert((await page.locator('#main').innerText()).includes(`${data.tests.length} / ${data.tests.length}`));
  await page.locator('[data-detail="AC-CRE-001"]').click();await page.locator('#detail-mask').waitFor({state:'visible'});assert((await page.locator('#detail-body').textContent()).includes('Passi'));await page.keyboard.press('Escape');
  await page.locator('[data-page=release]').click();assert((await page.locator('#main').innerText()).includes('Nessuna candidata'));
  await page.locator('[data-release="1.0.x"]').click();await page.waitForFunction(()=>document.getElementById('main').innerText.includes('100%'));
  await page.setViewportSize({width:390,height:844});await page.locator('[data-release="1.1.x"]').click();await page.waitForSelector('h1:has-text("Control Center 1.1.0")');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth+1),'mobile layout overflow');
  // 1.1 failure does not invalidate the stable view; preserve previous data and signal stale state.
  await page.unroute('https://raw.githubusercontent.com/jeckodevelopment/jd-learn-dashboard/main/data/**');
  await page.route('https://raw.githubusercontent.com/jeckodevelopment/jd-learn-dashboard/main/data/**',async route=>{
   const name=path.basename(new URL(route.request().url()).pathname);if(name.startsWith('release-1.1.0'))return route.fulfill({status:503,body:'{}'});
   const file=path.join(root,'data',name);return route.fulfill({status:fs.existsSync(file)?200:404,contentType:'application/json',body:fs.existsSync(file)?fs.readFileSync(file,'utf8'):'{}'});
  });
  await page.locator('#refresh').click();await page.waitForFunction(()=>document.getElementById('sync-indicator').innerText.includes('non aggiornati'));
  assert((await page.locator('#main').innerText()).includes('Ultimo snapshot 1.1 valido'));
  await page.locator('[data-release="1.0.x"]').click();await page.waitForFunction(()=>document.getElementById('main').innerText.includes('100%'));
  assert.deepEqual(errors,[]);
  console.log('Dashboard browser regression: both releases, all views, filters, details, mobile and isolated refresh failure verified.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
