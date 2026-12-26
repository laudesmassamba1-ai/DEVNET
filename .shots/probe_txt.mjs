import { chromium } from 'playwright';
const base='http://localhost:3000';
const W=Number(process.env.W||390),H=Number(process.env.H||844);
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:W,height:H}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'}); await page.waitForTimeout(1400);
const btn=page.getByRole('button',{name:/Entrer comme/});
if(await btn.count()){await btn.first().click(); await page.waitForTimeout(1800);}
for(const r of process.argv.slice(2)){
  await page.goto(base+r,{waitUntil:'load'}); await page.waitForTimeout(3000);
  const t=await page.evaluate(()=>({txt:document.body.innerText.trim().slice(0,600), vis:[...document.querySelectorAll('main *, .body *')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&getComputedStyle(e).visibility!=='hidden'}).length}));
  console.log('==',r,'W='+W,'len='+t.txt.length,'visEls='+t.vis);
  console.log(t.txt.replace(/\n+/g,' | ').slice(0,500));
}
await browser.close();
