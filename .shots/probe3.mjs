import { chromium } from 'playwright';
const base='http://localhost:3000';
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:390,height:844}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'}); await page.waitForTimeout(1400);
const enter=page.getByRole('button',{name:/Entrer comme/});
if(await enter.count()){await enter.first().click(); await page.waitForTimeout(1800);}
await page.goto(base+'/feed',{waitUntil:'load'});
await page.waitForFunction(()=>document.body.innerText.trim().length>250,{timeout:20000});
await page.waitForTimeout(900);
const info = await page.evaluate(() => {
  const hdr=document.querySelector('.hdr');
  const out={};
  for (const el of hdr.querySelectorAll('*')) {
    const cs=getComputedStyle(el); const r=el.getBoundingClientRect();
    out[el.tagName+'.'+el.className]= {d:cs.display,v:cs.visibility,o:cs.opacity,color:cs.color,rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]};
  }
  const hdrCs=getComputedStyle(hdr);
  out['__hdr']={d:hdrCs.display,bg:hdrCs.backgroundColor,pos:hdrCs.position,z:hdrCs.zIndex,transform:hdrCs.transform,overflow:hdrCs.overflow};
  const main=document.querySelector('main.main'); const mcs=getComputedStyle(main);
  out['__main']={d:mcs.display,pos:mcs.position,transform:mcs.transform,overflow:mcs.overflow,rect:JSON.stringify(main.getBoundingClientRect())};
  const screen=document.querySelector('.screen'); const scs=getComputedStyle(screen);
  out['__screen']={d:scs.display,pos:scs.position,transform:scs.transform,overflow:scs.overflow,rect:JSON.stringify(screen.getBoundingClientRect())};
  const body=document.querySelector('.dn .body'); const bcs=getComputedStyle(body);
  out['__body']={d:bcs.display,pos:bcs.position,overflow:bcs.overflow,rect:JSON.stringify(body.getBoundingClientRect())};
  return out;
});
console.log(JSON.stringify(info,null,1));
await browser.close();
