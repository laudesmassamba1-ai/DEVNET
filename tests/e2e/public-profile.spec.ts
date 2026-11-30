import { expect, test } from "@playwright/test";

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
