import { chromium } from 'playwright';
const base='http://localhost:3000';
const W=Number(process.env.W||390), H=Number(process.env.H||844);
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:W,height:H}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'}); await page.waitForTimeout(1400);
const enter=page.getByRole('button',{name:/Entrer como?u?/});
const btn=page.getByRole('button',{name:/Entrer comme/});
if(await btn.count()){await btn.first().click(); await page.waitForTimeout(1800);}
for(const r of process.argv.slice(2)){
await page.goto(base+r,{waitUntil:'load'}); await page.waitForTimeout(2500);
const info=await page.evaluate(()=>{
  const out=[];
  for(const pre of document.querySelectorAll('pre, code, .code')){
    const b=pre.getBoundingClientRect(); if(b.width<10) continue;
    const cs=getComputedStyle(pre); const p=pre.parentElement; const pcs=p?getComputedStyle(p):null;
    out.push({tag:pre.tagName, cls:String(pre.className).slice(0,40), w:Math.round(b.width), r:Math.round(b.right),
      sw:pre.scrollWidth, cw:pre.clientWidth, ovx:cs.overflowX, white:cs.whiteSpace.slice(0,20),
      par:`${p?p.tagName+'.'+String(p.className).slice(0,30):''}`, povx:pcs?pcs.overflowX:''});
  }
  return out.slice(0,6);
});
console.log('==',r, JSON.stringify(info,null,1));
}
await browser.close();
