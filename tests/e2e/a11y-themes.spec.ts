import A11yAudit from "../../lib/a11y/audit";
import { expect, test } from "@playwright/test";
import { demoSession } from "./session";

/**
 * AX-01 — contrôle d'accessibilité sur les routes P0.
 *
 * Moteur interne (`lib/a11y/audit.ts`) : `axe-core` était sous MPL-2.0 et a
 * été remplacé par des règles écrites ici, sous la licence du dépôt.
 *
 * **Deux thèmes, deux passes.** Depuis `lib/themes.ts`, l'app porte la
 * charte papier (`charte`) et le classique orange/noir (`classique`).
 * Chaque thème a sa propre mesure de contraste : il ne suffit pas que la
 * charte passe, le classique doit passer aussi. La garde vérifie que le
 * thème attendu est bien posé sur `<html>` avant d'auditer.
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

const THEMES = [
  { id: "flamme", label: "flamme" },
  { id: "charte", label: "papier" },
  { id: "classique", label: "orange" },
] as const;

for (const theme of THEMES) {
  for (const route of ROUTES) {
    test(`a11y · ${route.label} · thème ${theme.label}`, async ({ page }) => {
      if (route.session) await demoSession(page);
      await page.addInitScript((id) => {
        localStorage.setItem("devnet:theme", id);
      }, theme.id);

      await page.goto(route.path, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2_500);

      await expect
        .poll(
          () =>
            page.evaluate(
              () => document.documentElement.dataset.theme ?? "absent",
            ),
          {
            message: `le thème ${theme.label} n'a pas été appliqué`,
            timeout: 10_000,
            intervals: [250, 500, 1_000, 2_000],
          },
        )
        .toBe(theme.id);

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
        `violations sur ${route.path} (${theme.label}) :\n${summary.join("\n")}`,
      ).toEqual([]);
    });
  }
}
