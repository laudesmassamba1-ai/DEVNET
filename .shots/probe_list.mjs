import { chromium } from 'playwright';
const base='http://localhost:3000';
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:1440,height:900}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'}); await page.waitForTimeout(1500);
const btn=page.getByRole('button',{name:/Entrer comme/});
if(await btn.count()){await btn.first().click(); await page.waitForTimeout(2000);}
await page.goto(base+'/messages',{waitUntil:'load'}); await page.waitForTimeout(3000);
const html=await page.evaluate(()=>{
  const l=document.querySelector('.msgs .list');
  return l? l.outerHTML.slice(0,2500) : 'NO .list';
});
console.log(html);
await browser.close();
