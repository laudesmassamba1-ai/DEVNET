import { chromium } from 'playwright';
const base='http://localhost:3000';
const routes=process.argv.slice(2);
const browser=await chromium.launch();
for (const theme of ['light','dark']) {
  const ctx=await browser.newContext({viewport:{width:Number(process.env.W||1440),height:Number(process.env.H||900)}, colorScheme:theme});
  const page=await ctx.newPage();
  page.on('pageerror',e=>console.log('PAGEERR',e.message));
  page.setDefaultTimeout(20000);
  await ctx.addInitScript((mode)=>{try{localStorage.setItem('devnet:mode',mode);localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}}, theme==='dark'?'sombre':'clair');
  await page.goto(base+'/login',{waitUntil:'load'});
  await page.waitForFunction(()=>document.body.innerText.trim().length>200,{timeout:20000}).catch(()=>{});
  await page.waitForTimeout(900);
  const enter=page.getByRole('button',{name:/Entrer comme/});
  if(await enter.count()){await enter.first().click(); await page.waitForTimeout(2000);}
  for (const r of routes){
    await page.goto(base+r,{waitUntil:'load'}).catch(e=>console.log('NAVERR',r));
    await page.waitForFunction(()=>document.body.innerText.trim().length>200,{timeout:20000}).catch(()=>{});
    await page.waitForTimeout(900);
    const info=await page.evaluate(()=>({title:document.title, scrollW:document.documentElement.scrollWidth, innerW:window.innerWidth, theme:document.documentElement.dataset.theme, mode:document.documentElement.dataset.mode}));
    console.log(theme, r, JSON.stringify(info));
    await page.screenshot({path:`/tmp/shots/${theme}${r.replace(/\//g,'_')}.png`, fullPage:false});
  }
  await ctx.close();
}
await browser.close();
