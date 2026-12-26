import { chromium } from 'playwright';
const base='file://' + process.cwd() + '/design-reference/devnet-reference.html';
const browser=await chromium.launch();
for (const screen of ['home','explore','messages','communities','profile','notifs']){
  const ctx=await browser.newContext({viewport:{width:1500,height:1000}});
  const page=await ctx.newPage();
  await page.goto(`${base}?device=desktop&theme=light&screen=${screen}`,{waitUntil:'networkidle'});
  await page.waitForTimeout(2000);
  const s=await page.evaluate(()=>{const a=document.querySelector('.screen.active'); return a?a.dataset.screen:'none';});
  console.log(screen,'->',s);
  await ctx.close();
}
await browser.close();
