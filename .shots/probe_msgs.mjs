import { chromium } from 'playwright';
const base='http://localhost:3000';
const W=Number(process.env.W||390), H=Number(process.env.H||844);
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:W,height:H}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'});
await page.waitForTimeout(1400);
const enter=page.getByRole('button',{name:/Entrer comme/});
if(await enter.count()){await enter.first().click(); await page.waitForTimeout(1800);}
await page.goto(base+(process.argv[2]||'/messages'),{waitUntil:'load'});
await page.waitForTimeout(2500);
const info=await page.evaluate(()=>{
  const sel=['.dn','.body','.msgs','.msgs .list','.msgs .pane','.msgs .pane.open','.tabbar','.dn-welcome'];
  const rows=[];
  for(const s of sel){const e=document.querySelector(s); if(!e){rows.push([s,'MISSING']);continue;}
    const b=e.getBoundingClientRect(); const cs=getComputedStyle(e);
    rows.push([s,`pos=${cs.position} w=${Math.round(b.width)} l=${Math.round(b.left)} r=${Math.round(b.right)} disp=${cs.display} vis=${cs.visibility} tr=${cs.transform.slice(0,30)} ovx=${cs.overflowX}`]);}
  return {rows, iw:innerWidth, bodySW:document.body.scrollWidth, docSW:document.documentElement.scrollWidth};
});
console.log(info.iw, info.bodySW, info.docSW);
for(const [a,b] of info.rows) console.log(a.padEnd(24), b);
await browser.close();
