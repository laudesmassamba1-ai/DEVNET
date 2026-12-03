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
    await expect(page.getByRole("heading", { name: /Ateliers qui recrutent/ })).toBeVisible({
      timeout: 30_000,
    });

    const atelier = page.getByRole("link", { name: /Carnet de quartier/ });
    await expect(atelier).toHaveAttribute("href", /^\/projects\/p-\d+$/);

    const cercle = page.getByRole("link", { name: /Cybersécurité/ }).first();
    await expect(cercle).toHaveAttribute("href", /^\/communities\/[a-z0-9-]+$/);

    const suivre = page.getByRole("heading", { name: /À suivre/ });
    await suivre.scrollIntoViewIfNeeded();
    await expect(suivre).toBeVisible();
    await expect(page.getByRole("button", { name: "Suivre" }).first()).toBeVisible();
  });


  test("publie un titre et rend les adresses du texte cliquables", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await demoSession(page);

    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "Publier" }).first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Publier" }).first().click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.getByLabel("Titre facultatif").fill("Le lien qui ne menait nulle part");
    await page
      .getByLabel("Texte de la publication")
      .fill("Voir exemple.com/fil, puis écris à koffi@exemple.com si le rendu casse.");
    await dialog.getByRole("button", { name: "Publier" }).click();

    const heading = page.getByRole("heading", { name: "Le lien qui ne menait nulle part" });
    await expect(heading).toBeVisible({ timeout: 15_000 });

    const post = heading.locator("xpath=ancestor::article[1]");
    const link = post.getByRole("link", { name: "exemple.com/fil" });
    await expect(link).toHaveAttribute("href", "https://exemple.com/fil");
    await expect(post.locator('a[href^="mailto:"]')).toHaveCount(0);

    await page.screenshot({ path: "test-results/post-title-mobile.png", fullPage: false });
  });
});
