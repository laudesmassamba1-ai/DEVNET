import { chromium } from 'playwright';
const base='http://localhost:3000';
const W=Number(process.env.W||1440), H=Number(process.env.H||900);
const route=process.argv[2]||'/profile';
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:W,height:H}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decaredAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'});
await page.waitForTimeout(1400);
const enter=page.getByRole('button',{name:/Entrer comme/});
if(await enter.count()){await enter.first().click(); await page.waitForTimeout(1800);}
await page.goto(base+route,{waitUntil:'load'});
for(const t of [300,600,900,1400,2000,3000]){
  await page.waitForTimeout(t===300?300:t-([300,600,900,1400,2000,3000][[300,600,900,1400,2000,3000].indexOf(t)-1]||0));
  const info=await page.evaluate(()=>[...document.querySelectorAll('h1')].map(h=>{const r=h.getBoundingClientRect();const cs=getComputedStyle(h);return {txt:(h.innerText||'').slice(0,30),cls:String(h.className).slice(0,40),vis:cs.visibility,op:cs.opacity,disp:cs.display,h:Math.round(r.height),y:Math.round(r.top)};}));
  console.log(t, JSON.stringify(info));
}
await browser.close();
