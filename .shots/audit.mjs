import { chromium } from 'playwright';
const base='http://localhost:3000';
const theme=process.env.MODE==='dark'?'sombre':'clair';
const W=Number(process.env.W||390), H=Number(process.env.H||844);
const tag=process.env.TAG||`${W}${process.env.MODE==='dark'?'d':'l'}`;
const routes=process.argv.slice(2);
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:W,height:H}});
await ctx.addInitScript((mode)=>{try{localStorage.setItem('devnet:mode',mode);localStorage.setItem('devnet.cookie-consent.v1',JSON.stringify({version:1,necessary:true,preferences:true,analytics:false,decidedAt:new Date().toISOString()}));}catch{}},theme);
const page=await ctx.newPage();
const errs=[];
page.on('pageerror',e=>errs.push(`PAGEERR ${e.message}`));
page.on('console',m=>{if(m.type()==='error')errs.push(`CONSOLE ${m.text().slice(0,200)}`)});
page.setDefaultTimeout(20000);
await page.goto(base+'/login',{waitUntil:'load'});
await page.waitForTimeout(1400);
const enter=page.getByRole('button',{name:/Entrer comme/});
if(await enter.count()){await enter.first().click(); await page.waitForTimeout(1800);}
for(const r of routes){
  errs.length=0;
  await page.goto(base+r,{waitUntil:'load'}).catch(()=>errs.push('NAVFAIL'));
  await page.waitForFunction(()=>document.body.innerText.trim().length>250,{timeout:20000}).catch(()=>errs.push('EMPTY'));
  await page.waitForTimeout(900);
  const info=await page.evaluate(()=>({
    sw:document.documentElement.scrollWidth, iw:innerWidth,
    text:document.body.innerText.trim().length,
    t:document.title,
    overflow: [...document.querySelectorAll('body *')].filter(e=>{
      const b=e.getBoundingClientRect();
      if(!(b.width>0&&b.right>innerWidth+2)) return false;
      if(e.closest('.chans,.tags,.tabs,.rail,.srv,.shows,.lives,.stories,.dn-stories,.dn-rows,.filterbar')) return false;
      if(getComputedStyle(e).visibility==='hidden') return false;
      let p=e.parentElement;
      while(p&&p!==document.body){const c=getComputedStyle(p);
        if(['auto','scroll'].includes(c.overflowX)) return false;
        if(c.overflowX==='hidden'&&p.scrollWidth>p.clientWidth+2) return false;
        p=p.parentElement;}
      return true;
    }).slice(0,4).map(e=>`${e.tagName}.${String(e.className).slice(0,40)}`),
  }));
  console.log(tag, r, JSON.stringify({...info, errs:[...new Set(errs)]}));
  const name=r.replace(/[^a-z0-9]+/gi,'_');
  await page.screenshot({path:`/tmp/shots/audit_${tag}_${name}.png`});
}
await browser.close();
