import { chromium } from 'playwright';
const base='http://localhost:3000';
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:390,height:844}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
page.on('pageerror',e=>console.log('PAGEERR',e.message));
await page.goto(base+'/login',{waitUntil:'load'});
await page.waitForTimeout(1500);
const enter=page.getByRole('button',{name:/Entrer comme/});
if(await enter.count()){await enter.first().click(); await page.waitForTimeout(2500);}
await page.goto(base+'/feed',{waitUntil:'load'});
for (const t of [1000,3000,6000,10000]) {
  await page.waitForTimeout(t===1000?1000:t-1000);
  const info=await page.evaluate(()=>({
    text:document.body.innerText.trim().length,
    html:document.body.innerHTML.slice(0,600),
    hasShell:!!document.querySelector('.dn-host'),
    hasMain:!!document.querySelector('main.main'),
    mainLen:document.querySelector('main')?.innerText.length,
  }));
  console.log('after',t,'ms',JSON.stringify(info));
}
await page.screenshot({path:'/tmp/shots/probe_feed390.png'});
await browser.close();
