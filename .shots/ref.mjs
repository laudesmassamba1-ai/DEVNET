import { chromium } from 'playwright';
const base='file://' + process.cwd() + '/design-reference/devnet-reference.html';
const browser=await chromium.launch();
const cases=[
  ['phone','light','home'],['phone','dark','home'],
  ['desktop','light','home'],['desktop','dark','home'],
  ['phone','light','explore'],['phone','light','communities'],['phone','light','messages'],['phone','light','profile'],['phone','light','notifs'],
  ['desktop','light','messages'],['desktop','light','communities'],
  ['desktop','light','explore'],['desktop','light','profile'],['desktop','light','notifs'],
  ['desktop','dark','messages'],['desktop','dark','explore'],['desktop','dark','profile'],['desktop','dark','notifs'],['desktop','dark','communities'],
];
for (const [dev,th,screen] of cases){
  const ctx=await browser.newContext({viewport:{width: dev==='phone'?500:1500, height: dev==='phone'?960:1000}});
  const page=await ctx.newPage();
  const url = `${base}?device=${dev}&theme=${th}&screen=${screen}`;
  await page.goto(url,{waitUntil:'networkidle'});
  await page.waitForTimeout(1800);
  await page.screenshot({path:`/tmp/shots/ref_${dev}_${th}_${screen}.png`});
  await ctx.close();
}
await browser.close();
