import { chromium } from 'playwright';
const base='http://localhost:3000';
const b=await chromium.launch();
for(const theme of ['light','dark']){
  const ctx=await b.newContext({viewport:{width:Number(process.env.W||1440),height:Number(process.env.H||900)},colorScheme:theme});
  await ctx.addInitScript((mode)=>{try{localStorage.setItem('devnet:mode',mode);localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}},theme==='dark'?'sombre':'clair');
  const p=await ctx.newPage();
  for(const r of process.argv.slice(2)){
    await p.goto(base+r,{waitUntil:'load'}); await p.waitForTimeout(1500);
    const info=await p.evaluate(()=>({t:document.title,sw:document.documentElement.scrollWidth,iw:innerWidth}));
    console.log(theme,r,JSON.stringify(info));
    await p.screenshot({path:`/tmp/shots/${theme}${r.replace(/\//g,'_')}.png`});
  }
  await ctx.close();
}
await b.close();
