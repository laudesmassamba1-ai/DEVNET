const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push("PE " + String(e).slice(0, 200)));
  await page.goto("http://localhost:3210/not-found-probe-x", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1500);
  const el = await page.$("#status-composer-stage");
  console.log("stage exists:", Boolean(el));
  if (!el) { console.log("page text:", (await page.textContent("body") || "").slice(0, 200)); }
  if (el) {
    await el.evaluate((node) => { node.setAttribute("data-probe", "1"); });
    console.log("ok");
  }
  console.log("errors:", JSON.stringify(errs.slice(0, 4)));
  await browser.close();
})();