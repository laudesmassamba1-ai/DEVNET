const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.addInitScript(() => localStorage.setItem('devnet.demo.session','u-koffi'));
  await p.goto('http://localhost:3210/login', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForTimeout(4000);
  console.log('authLinks-demo', await p.locator('a[href*="/api/auth/oauth"]').count());
  await b.close();
})();
