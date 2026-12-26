import { chromium } from 'playwright';
const base='http://localhost:3000';
const W=Number(process.env.W||1440),H=Number(process.env.H||900);
const route=process.argv[2];
const out=process.argv[3]||'/tmp/shots/one.png';
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:W,height:H}});
await ctx.addInitScript(()=>{try{localStorage.setItem('devnet:mode',process.env.MODE==='dark'?'sombre':'clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const page=await ctx.newPage();
await page.goto(base+'/login',{waitUntil:'load'}); await page.waitForTimeout(1500);
const b=page.getByRole('button',{name:/Entrer comme/});
if(await b.count()){await b.first().click(); await page.waitForTimeout(2000);}
await page.goto(base+route,{waitUntil:'load'});
await page.waitForFunction(()=>document.body.innerText.trim().length>250,{timeout:20000}).catch(()=>{});
await page.waitForTimeout(Number(process.env.WAIT||2500));
const t=await page.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,txt:document.body.innerText.trim().length}));
console.log(route,JSON.stringify(t));
await page.screenshot({path:out});
await browser.close();
