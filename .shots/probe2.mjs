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
  const r=hdr?.getBoundingClientRect();
  const stories=document.querySelector('.dn-stories, .stories');
  const sr=stories?.getBoundingClientRect();
  const wrap=document.querySelector('.wrap')?.getBoundingClientRect();
  return {
    hdr: hdr? {cls:hdr.className, rect:[r.x,r.y,r.width,r.height], html:hdr.outerHTML.slice(0,500)}:null,
    stories: stories? {cls:stories.className, rect:[sr.x,sr.y,sr.width,sr.height]}:null,
    wrap: wrap? [wrap.x,wrap.y,wrap.width,wrap.height]:null,
    firstChildren: [...(document.querySelector('.wrap')?.children||[])].map(e=>`${e.tagName}.${String(e.className).slice(0,50)}@${Math.round(e.getBoundingClientRect().y)}`),
  };
});
console.log(JSON.stringify(info,null,1));
await page.screenshot({path:'/tmp/shots/probe2_feed390.png', clip:{x:0,y:0,width:390,height:400}});
await browser.close();
