import { expect, test } from "@playwright/test";

/**
 * A11 — consentement cookies et stockage local.
 *
 * Le bandeau doit apparaître sans session, disparaître après un choix,
 * rester absent au rechargement, et pouvoir être rouvert depuis le pied
 * de page. Le test vérifie aussi que le choix est réellement écrit.
 */
test("A11 : le consentement est demandé, conservé et modifiable", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const dialog = page.getByRole("dialog", { name: /cookies et stockage local/i });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(dialog).toContainText(/aucun cookie publicitaire/i);

  await dialog.getByRole("button", { name: /tout refuser/i }).click();
  await expect(dialog).toBeHidden();

  const refused = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("devnet.cookie-consent.v1") ?? "null"),
  );
  expect(refused).toMatchObject({
    version: 1,
    necessary: true,
    preferences: false,
    analytics: false,
  });

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: /^cookies$/i }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: /nécessaire/i })).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: /nécessaire/i })).toBeDisabled();

  await dialog.getByRole("button", { name: /tout accepter/i }).click();
  await expect(dialog).toBeHidden();

  const accepted = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("devnet.cookie-consent.v1") ?? "null"),
  );
  expect(accepted).toMatchObject({ preferences: true, analytics: true });
});
