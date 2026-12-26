import { expect, test } from "@playwright/test";
import { demoSession } from "./session";

/**
 * Un titre, un texte avec une adresse nue, et le rendu réel de la carte.
 *
 * Ce parcours couvre les trois maillons qui doivent rester d’accord :
 * le champ, la colonne `title`, et le lien cliquable dans le corps. Une
 * adresse électronique voisine sert de témoin négatif : elle ne doit
 * jamais devenir un site.
 */
test.describe("publication", () => {
  test("remplit le rail droit de portes réelles", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await demoSession(page);

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    // Le défi se relève là où il s'accomplit, pas sur le profil.
    await expect(page.getByRole("heading", { name: "Défi du jour" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Relever", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /#debogage/ }).first()).toHaveAttribute("href", /debogage/);

    const suivre = page.getByRole("heading", { name: /À suivre/ });
    await suivre.scrollIntoViewIfNeeded();
    await expect(suivre).toBeVisible();
    await expect(page.getByRole("button", { name: "Suivre" }).first()).toBeVisible();
  });


  test("le repost a son bouton dans la ligne d'actions", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await demoSession(page);

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    const repost = page.getByRole("button", { name: /^Republier/ }).first();
    await expect(repost).toBeVisible({ timeout: 30_000 });
    await expect(repost).toHaveAttribute("aria-pressed", "false");
    await expect(repost).toHaveAttribute("title", "Republier dans mon fil");
  });

  test("coller un sticker tient après rechargement", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await demoSession(page);
    await page.goto("/feed", { waitUntil: "domcontentloaded" });

    const card = page.locator("article").first();
    await card.getByRole("button", { name: "Coller un sticker" }).click({ timeout: 30_000 });
    await card.getByRole("button", { name: "J'adore", exact: true }).click();
    const mine = card.getByRole("button", { name: /^J'adore, .*décoller/ });
    await expect(mine).toHaveAttribute("aria-pressed", "true");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(mine).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  });

  test("publie un titre et rend les adresses du texte cliquables", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await demoSession(page);

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    const publish = page.getByRole("button", { name: "Publier", exact: true }).first();
    await expect(publish).toBeVisible({ timeout: 30_000 });
    await publish.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.getByLabel("Titre facultatif").fill("Le lien qui ne menait nulle part");
    await page
      .getByLabel("Texte de la publication")
      .fill("Voir exemple.com/fil, puis écris à koffi@exemple.com si le rendu casse.");
    await dialog.getByRole("button", { name: "Publier", exact: true }).click();

    const heading = page.getByRole("heading", { name: "Le lien qui ne menait nulle part" });
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const post = heading.locator("xpath=ancestor::article[1]");
    const link = post.getByRole("link", { name: "exemple.com/fil" });
    await expect(link).toHaveAttribute("href", "https://exemple.com/fil");
    await expect(post.locator('a[href^="mailto:"]')).toHaveCount(0);

    await page.screenshot({ path: "test-results/post-title-mobile.png", fullPage: false });
  });
});
