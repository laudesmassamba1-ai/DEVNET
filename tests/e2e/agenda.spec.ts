import { expect, test } from "@playwright/test";
import { demoSession } from "./session";

/** L'agenda : annoncer, s'inscrire, et retrouver les deux après rechargement. */
test("annonce un rendez-vous et garde l'inscription", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await demoSession(page);
  await page.goto("/agenda", { waitUntil: "domcontentloaded" });

  const go = page.getByRole("button", { name: /Aller à Revue d'interfaces/ });
  await go.click({ timeout: 30_000 });
  const going = page.getByRole("button", { name: /Ne plus aller à Revue d'interfaces/ });
  await expect(going).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Planifier", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Annoncer un rendez-vous" });
  await dialog.getByRole("button", { name: "Annoncer", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(/titre/);

  const day = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  await dialog.getByLabel("Titre").fill("Pair programming du soir");
  await dialog.getByLabel("Jour").fill(day);
  await dialog.getByLabel("Lieu").fill("En ligne");
  await dialog.getByRole("button", { name: "Annoncer", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText("Pair programming du soir")).toBeVisible({ timeout: 30_000 });
  await expect(going).toHaveAttribute("aria-pressed", "true");
});
