import { chromium } from 'playwright';
const b=await chromium.launch(); const c=await b.newContext({viewport:{width:1440,height:900}});
await c.addInitScript(()=>{try{localStorage.setItem('devnet:mode','clair');localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}});
const p=await c.newPage();
await p.goto('http://localhost:3000/login',{waitUntil:'load'}); await p.waitForTimeout(1500);
const e=p.getByRole('button',{name:/Entrer comme/}); if(await e.count()){await e.first().click(); await p.waitForTimeout(2000);}
await p.goto('http://localhost:3000/communities',{waitUntil:'load'}); await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('a[href*="/communities/"]')].map(a=>a.getAttribute('href')))));
await b.close();
