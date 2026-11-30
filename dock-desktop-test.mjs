import { chromium } from "@playwright/test";
const b = await chromium.launch();
const ctx = await b.newContext();
const p = await ctx.newPage();
await p.setViewportSize({ width: 1440, height: 900 });
await p.goto("http://localhost:3100/login");
await p.fill('input[type="email"]', "qa-dock@devnet.test");
await p.fill('input[type="password"]', "devnet123");
await p.click('button:has-text("Se connecter")');
await p.waitForURL("**/feed", { timeout: 15000 });
await p.waitForTimeout(1000);
const dump = () => p.evaluate(() => {
  const n = document.querySelector("body > div > nav");
  return n ? {cls: [...n.classList].filter(c => c.startsWith("floating")), rect: n.getBoundingClientRect().top} : "absent";
});
console.log("avant :", JSON.stringify(await dump()));
await p.mouse.move(720, 893);
await p.waitForTimeout(500);
console.log("après souris en bas :", JSON.stringify(await dump()));
await p.screenshot({ path: "/tmp/dock-desktop.png" });
// remonter la souris
await p.mouse.move(720, 500);
await p.waitForTimeout(500);
console.log("après remontée :", JSON.stringify(await dump()));
await b.close();
