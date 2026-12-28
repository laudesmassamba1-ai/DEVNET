import A11yAudit from "../../lib/a11y/audit";
import { expect, test } from "@playwright/test";
import { demoSession } from "./session";

/**
 * AX-01 — contrôle d'accessibilité sur les routes P0.
 *
 * Moteur interne (`lib/a11y/audit.ts`) : `axe-core` était sous MPL-2.0 et a
 * été remplacé par des règles écrites ici, sous la licence du dépôt.
 *
 * **Deux modes, deux passes.** Depuis `lib/apparence.ts`, l'app se lit en
 * sombre (par défaut) ou en clair. Chaque mode a sa propre mesure de
 * contraste. La garde vérifie que le mode attendu est bien posé sur
 * `<html>` avant d'auditer.
 *
 * Blocage sur `critical` et `serious` uniquement : c'est le seuil de la
 * porte AX-05, et `moderate` contient des règles de style contestables.
 */
const ROUTES = [
  { path: "/login", label: "connexion", session: false },
  { path: "/feed", label: "fil", session: true },
  { path: "/profile", label: "profil", session: true },
  { path: "/messages", label: "messages", session: true },
];

const MODES = [
  { id: "sombre", label: "sombre" },
  { id: "clair", label: "clair" },
] as const;

for (const mode of MODES) {
  for (const route of ROUTES) {
    test(`a11y · ${route.label} · mode ${mode.label}`, async ({ page }) => {
      if (route.session) await demoSession(page);
      await page.addInitScript((id) => {
        localStorage.setItem("devnet:apparence", id);
      }, mode.id);

      await page.goto(route.path, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle");
      await page.waitForFunction(
        () => {
          const root = getComputedStyle(document.documentElement);
          return root.getPropertyValue("--bg").trim() !== "" && root.getPropertyValue("--tx").trim() !== "";
        },
        undefined,
        { timeout: 30_000 },
      );
      await page.waitForTimeout(2_500);

      await expect
        .poll(
          () =>
            page.evaluate(
              () => document.documentElement.dataset.mode ?? "absent",
            ),
          {
            message: `le mode ${mode.label} n'a pas été appliqué`,
            timeout: 10_000,
            intervals: [250, 500, 1_000, 2_000],
          },
        )
        .toBe(mode.id);
      await page.waitForTimeout(600);
      await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; }" });
      await page.waitForTimeout(150);

      const results = await new A11yAudit({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();

      const blocking = results.violations.filter(
        (violation) => violation.impact === "critical" || violation.impact === "serious",
      );

      const summary = blocking.map(
        (violation) =>
          `${violation.id} (${violation.impact}) × ${violation.nodes.length} : ${violation.help}`,
      );

      expect(
        blocking,
        `violations sur ${route.path} (${mode.label}) :\n${summary.join("\n")}`,
      ).toEqual([]);
    });
  }
}
