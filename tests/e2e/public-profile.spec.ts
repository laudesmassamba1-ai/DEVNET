import { expect, test } from "@playwright/test";
import { demoSession } from "./session";

/**
 * C10 — un profil partagé se lit sans compte.
 *
 * Le lien `/u/koffi` doit rendre l'identité et les onglets, pas une
 * redirection vers la connexion. Les gestes qui exigent une session
 * restent absents : suivre, signaler, protéger.
 */
test("C10 : le profil public est lisible sans session", async ({ page }) => {
  await page.goto("/u/koffi", { waitUntil: "domcontentloaded" });

  await expect(page.getByText("@koffi").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("tab", { name: /preuves/i })).toBeVisible();
  await expect(page.getByRole("tab", { name: /publications/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /se connecter/i })).toBeVisible();

  await expect(page.getByRole("button", { name: /suivre koffi/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /protéger/i })).toHaveCount(0);
});

/** Le profil : les onglets sont atteignables d'emblée et mènent quelque part. */
test("son profil montre identité, onglets et réglages sur téléphone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await demoSession(page);
  await page.goto("/profile", { waitUntil: "domcontentloaded" });

  const tabs = page.getByRole("tablist", { name: "Contenu du profil" });
  await expect(tabs).toBeInViewport({ timeout: 30_000 });
  await tabs.getByRole("tab", { name: /Progrès/ }).click();
  await expect(tabs.getByRole("tab", { name: /Progrès/ })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "Compte et réglages" }).click();
  await page.getByText("Tous les réglages").click();
  await expect(page).toHaveURL(/\/settings/);
});

/** Un « j'aime » d'avant les votes négatifs se retourne, et le reste. */
test("un vote changé sur un profil tient après rechargement", async ({ page }) => {
  await demoSession(page);
  await page.goto("/u/aminata_dev", { waitUntil: "domcontentloaded" });

  const vote = page.locator(".fx-vote").first();
  const up = vote.locator(".fx-vote__u");
  const down = vote.locator(".fx-vote__d");
  await expect(up).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  const before = Number(await vote.locator(".fx-vote__sc").innerText());

  await down.click();
  await expect(vote.locator(".fx-vote__sc")).toHaveText(String(before - 2));
  await down.click();
  await expect(vote.locator(".fx-vote__sc")).toHaveText(String(before - 1));
  await down.click();
  await page.waitForTimeout(600);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(down).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  await expect(vote.locator(".fx-vote__sc")).toHaveText(String(before - 2));
});
