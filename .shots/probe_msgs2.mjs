import { chromium } from 'playwright';
const base='http://localhost:3000';
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:1440,height:900}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'}); await page.waitForTimeout(1500);
const btn=page.getByRole('button',{name:/Entrer como?u?/});
const b=page.getByRole('button',{name:/Entrer comme/});
if(await b.count()){await b.first().click(); await page.waitForTimeout(2000);}
await page.goto(base+'/messages',{waitUntil:'load'}); await page.waitForTimeout(3000);
const out=await page.evaluate(()=>{
  const m=document.querySelector('.msgs');
  if(!m) return {noMsgs:true, body:document.body.className, html:document.body.innerHTML.slice(0,800)};
  return {html:m.outerHTML.slice(0,3000), kids:[...m.children].map(c=>`${c.tagName}.${c.className}`)};
});
console.log(JSON.stringify(out,null,1).slice(0,3500));
await browser.close();
