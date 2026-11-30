import { chromium } from "@playwright/test";
const b = await chromium.launch();

async function login(page, vp) {
  await page.setViewportSize(vp);
  await page.goto("http://localhost:3100/login");
  await page.fill('input[type="email"]', "qa-dock@devnet.test");
  await page.fill('input[type="password"]', "devnet123");
  await page.click('button:has-text("Se connecter")');
  await page.waitForURL("**/feed", { timeout: 15000 });
  await page.waitForTimeout(800);
}

const m = await b.newContext();
const mp = await m.newPage();
await login(mp, { width: 390, height: 800 });
const floatingDock = await mp.locator("nav.floating-dock-in, nav.floating-dock-out, nav.floating-dock-hidden").count();
const bottomNav = await mp.locator('[data-shell="dock"]:visible').count();
console.log("mobile 390: floatingDock =", floatingDock, "| bottomNav visible =", bottomNav);
await mp.screenshot({ path: "/tmp/dock-mobile.png" });

const d = await b.newContext();
const dp = await d.newPage();
await login(dp, { width: 1440, height: 900 });
await dp.mouse.move(720, 893);
await dp.waitForTimeout(400);
const dock = dp.locator("nav.floating-dock-in, nav.floating-dock-out, nav.floating-dock-hidden");
console.log("desktop 1440: nb =", await dock.count(), "| visible =", await dock.first().isVisible());
const box = await dock.first().boundingBox();
console.log("box:", JSON.stringify(box));
await dp.screenshot({ path: "/tmp/dock-desktop.png" });
await b.close();
