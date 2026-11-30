import { chromium } from "@playwright/test";
const b = await chromium.launch();
const ctx = await b.newContext();
const p = await ctx.newPage();
await p.setViewportSize({ width: 1440, height: 900 });
await p.goto("http://localhost:3100/login", { waitUntil: "domcontentloaded" });
await p.waitForSelector('input[type="email"]', { timeout: 60000 });
await p.fill('input[type="email"]', "qa-dock@devnet.test");
await p.fill('input[type="password"]', "devnet123");
await p.click('button:has-text("Se connecter")');
await p.waitForURL("**/feed", { timeout: 30000 });
await p.waitForTimeout(1500);
// quitter la visite de bienvenue si présente
const quitter = p.locator('button:has-text("Quitter")');
if (await quitter.count()) await quitter.first().click().catch(() => {});
await p.waitForTimeout(1200);
// révélations successives (le premier move peut être avalé par la transition)
await p.mouse.move(720, 600);
await p.mouse.move(720, 893);
await p.waitForTimeout(300);
await p.mouse.move(720, 893);
await p.waitForTimeout(500);
await p.waitForTimeout(3500);
await p.mouse.move(720, 600);
await p.mouse.move(720, 893);
await p.waitForTimeout(300);
await p.mouse.move(720, 893);
await p.waitForTimeout(500);
await p.evaluate(() => {
  const t = document.querySelectorAll('body > div > nav button[aria-haspopup="menu"]')[1];
  t.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
});
await p.waitForTimeout(450);
await p.screenshot({ path: "/tmp/dock-final.png" });
await b.close();
console.log("capture ok");
