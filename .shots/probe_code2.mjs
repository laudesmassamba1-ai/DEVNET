import { chromium } from 'playwright';
const base='http://localhost:3000';
const W=Number(process.env.W||390), H=Number(process.env.H||844);
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:W,height:H}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'}); await page.waitForTimeout(1400);
const btn=page.getByRole('button',{name:/Entrer comme/});
if(await btn.count()){await btn.first().click(); await page.waitForTimeout(1800);}
for(const r of process.argv.slice(2)){
await page.goto(base+r,{waitUntil:'load'}); await page.waitForTimeout(2500);
const info=await page.evaluate(()=>{
  const out=[];
  for(const pre of document.querySelectorAll('pre')){
    const b=pre.getBoundingClientRect(); if(b.width<10) continue;
    const cs=getComputedStyle(pre);
    const clipped = pre.scrollWidth>pre.clientWidth+2 && cs.overflowX==='hidden';
    const scrollable = pre.scrollWidth>pre.clientWidth+2 && ['auto','scroll'].includes(cs.overflowX);
    out.push(`${String(pre.className).slice(0,34)}|w=${Math.round(b.width)} sw=${pre.scrollWidth} cw=${pre.clientWidth} ovx=${cs.overflowX} => ${clipped?'CLIPPED':scrollable?'SCROLL':'ok'}`);
  }
  // also check any element with white-space:pre that overflows and is not inside a scroller
  const bad=[];
  for(const e of document.querySelectorAll('body *')){
    if(getComputedStyle(e).whiteSpace!=='pre') continue;
    const b=e.getBoundingClientRect();
    if(b.right>innerWidth+2 && b.width>0){
      let p=e.parentElement, inScroller=false;
      while(p){const c=getComputedStyle(p); if(['auto','scroll'].includes(c.overflowX)||c.overflowX==='hidden'&&p.scrollWidth>p.clientWidth){inScroller=true;break;} p=p.parentElement;}
      if(!inScroller) bad.push(`${e.tagName}.${String(e.className).slice(0,30)} r=${Math.round(b.right)}`);
    }
  }
  return {pre:out, bad:bad.slice(0,6)};
});
console.log('==',r); info.pre.forEach(x=>console.log('  ',x)); if(info.bad.length)console.log('  BAD:',info.bad.join(' ; '));
}
await browser.close();
