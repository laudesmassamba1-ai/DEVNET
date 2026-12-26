import { chromium } from 'playwright';
const base='http://localhost:3000';
const W=390,H=844;
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:W,height:H}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'}); await page.waitForTimeout(1400);
const btn=page.getByRole('button',{name:/Entrer comme/});
if(await btn.count()){await btn.first().click(); await page.waitForTimeout(1800);}
await page.goto(base+'/feed',{waitUntil:'load'}); await page.waitForTimeout(3000);
const info=await page.evaluate(()=>{
  const res=[];
  for(const pre of document.querySelectorAll('pre')){
    if(pre.scrollWidth<=pre.clientWidth+2) continue;
    let p=pre.parentElement, chain=[], scroller=null;
    while(p&&p!==document.body){const c=getComputedStyle(p);
      chain.push(`${p.tagName}.${String(p.className).slice(0,26)}[ovx=${c.overflowX} sw=${p.scrollWidth} cw=${p.clientWidth}]`);
      if(['auto','scroll'].includes(c.overflowX)){scroller=chain[chain.length-1];break;} p=p.parentElement;}
    res.push({cls:String(pre.className).slice(0,30), ovx:getComputedStyle(pre).overflowX, scroll:!!scroller, scroller, chain:chain.slice(0,3)});
  }
  return res.slice(0,4);
});
console.log(JSON.stringify(info,null,1));
await browser.close();
