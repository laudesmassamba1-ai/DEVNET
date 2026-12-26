import { chromium } from 'playwright';
const base='http://localhost:3000';
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:390,height:844}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'}); await page.waitForTimeout(1400);
const enter=page.getByRole('button',{name:/Entrer comme/});
if(await enter.count()){await enter.first().click(); await page.waitForTimeout(1800);}
for (const [r,name] of [['/feed','feed'],['/messages','messages']]) {
  await page.goto(base+r,{waitUntil:'load'});
  await page.waitForFunction(()=>document.body.innerText.trim().length>250,{timeout:20000});
  await page.waitForTimeout(1200);
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForTimeout(300);
  await page.screenshot({path:`/tmp/shots/top_${name}_390.png`});
}
await browser.close();
