import { chromium } from 'playwright';
const base='http://localhost:3000';
const W=Number(process.env.W||390), H=Number(process.env.H||844);
const routes=process.argv.slice(2);
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:W,height:H}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'});
await page.waitForTimeout(1400);
const enter=page.getByRole('button',{name:/Entrer comme/});
if(await enter.count()){await enter.first().click(); await page.waitForTimeout(1800);}
for(const r of routes){
  await page.goto(base+r,{waitUntil:'load'}).catch(()=>{});
  await page.waitForFunction(()=>document.body.innerText.trim().length>150,{timeout:20000}).catch(()=>{});
  await page.waitForTimeout(900);
  const info=await page.evaluate(()=>{
    const out=[];
    for(const e of document.querySelectorAll('body *')){
      const b=e.getBoundingClientRect();
      if(b.width>0&&b.right>innerWidth+2){
        const cs=getComputedStyle(e);
        const p=e.parentElement; const pcs=p?getComputedStyle(p):null;
        out.push({sel:`${e.tagName}.${String(e.className).slice(0,50)}`,right:Math.round(b.right),w:Math.round(b.width),
          ox:cs.overflowX, par:`${p?p.tagName+'.'+String(p.className).slice(0,40):''}`, pox:pcs?pcs.overflowX:''});
      }
    }
    // also detect scroll containers
    const scrollers=[...document.querySelectorAll('body *')].filter(e=>e.scrollWidth>e.clientWidth+2&&['auto','scroll'].includes(getComputedStyle(e).overflowX)).slice(0,6)
      .map(e=>`${e.tagName}.${String(e.className).slice(0,45)} sw=${e.scrollWidth} cw=${e.clientWidth}`);
    return {n:out.length, top:out.slice(0,8), scrollers, bodySW:document.body.scrollWidth, docSW:document.documentElement.scrollWidth, iw:innerWidth};
  });
  console.log('==',r,JSON.stringify(info,null,1));
}
await browser.close();
