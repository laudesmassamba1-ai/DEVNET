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
await page.waitForTimeout(1500);
console.log(JSON.stringify(await page.evaluate(()=>{
  const s=document.querySelector('.screen');
  const h=document.querySelector('.hdr');
  const hr=h.getBoundingClientRect();
  const topEl=document.elementFromPoint(60,30);
  return {scrollTop:s.scrollTop, hdrRect:[hr.x,hr.y,hr.width,hr.height],
    hdrStyle:getComputedStyle(h).cssText.slice(0,0)||{pos:getComputedStyle(h).position,top:getComputedStyle(h).top,z:getComputedStyle(h).zIndex},
    elementAt60x30: topEl? topEl.tagName+'.'+String(topEl.className).slice(0,60):null,
    elementAt200x30: (()=>{const e=document.elementFromPoint(200,30);return e?e.tagName+'.'+String(e.className).slice(0,60):null})(),
  };
})));
await page.screenshot({path:'/tmp/shots/clip_hdr.png', clip:{x:0,y:0,width:390,height:70}});
await page.screenshot({path:'/tmp/shots/full_feed390.png', fullPage:false});
await browser.close();
