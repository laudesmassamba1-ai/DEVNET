import A11yAudit from "../../lib/a11y/audit";
import { expect, test } from "@playwright/test";
import { demoSession } from "./session";

/**
 * AX-01 / AX-03 — contrôle d'accessibilité sur les routes P0.
 *
 * Le moteur est `lib/a11y/audit.ts` : les règles WCAG utiles (noms
 * accessibles, alternatives, contraste calculé sur les couleurs rendues,
 * structure) y sont écrites en interne. `axe-core` était sous MPL-2.0 ; il a
 * été remplacé, pas désactivé — voir `docs/legal/LICENSE_CLEANUP_REPORT.md`.
 *
 * On bloque sur les violations **critiques et sérieuses** : un contraste
 * insuffisant ou un contrôle sans nom n'est pas un détail de revue, c'est
 * un écran inutilisable pour une partie des lecteurs.
 *
 * `color-contrast` est mesuré sur le thème sombre par défaut ; les autres
 * thèmes ont leurs propres tokens et leur propre passe dans
 * `a11y-themes.spec.ts`.
 */
const ROUTES = [
  { path: "/login", label: "connexion", session: false },
  { path: "/feed", label: "fil", session: true },
  { path: "/messages", label: "messages", session: true },
  { path: "/profile", label: "profil", session: true },
  { path: "/shift180", label: "shift180", session: true },
  { path: "/shift180/jour/1", label: "shift180 jour", session: true },
  { path: "/shift180/examen/1", label: "shift180 examen", session: true },
  { path: "/decouvrir", label: "explorer", session: true },
  { path: "/annonces", label: "annonces", session: true },
  { path: "/offres", label: "offres", session: true },
  { path: "/hackathons", label: "hackathons", session: true },
  { path: "/mentorat", label: "mentorat", session: true },
  { path: "/classement", label: "classement", session: true },
  { path: "/listes", label: "listes", session: true },
  { path: "/autour?langage=Rust", label: "autour d'un langage", session: true },
  { path: "/diplome/DN-AAAAA-AAAAA", label: "certificat introuvable", session: false },
];

for (const route of ROUTES) {
  test(`aucune violation critique sur ${route.label}`, async ({ page }) => {
    if (route.session) await demoSession(page);
    await page.goto(route.path, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle");
    // En développement, les feuilles de style arrivent par morceaux : on attend
    // que les jetons soient posés avant de mesurer un contraste.
    await page.waitForFunction(
      () => {
        const root = getComputedStyle(document.documentElement);
        return root.getPropertyValue("--bg").trim() !== "" && root.getPropertyValue("--tx").trim() !== "";
      },
      undefined,
      { timeout: 30_000 },
    );
    await page.waitForTimeout(2_500);
    // On mesure l'état stable : une transition de couleur en cours ferait
    // lire un contraste qui n'existe que quelques centièmes de seconde.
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

    expect(blocking, `violations sur ${route.path} :\n${summary.join("\n")}`).toEqual([]);
  });
}
