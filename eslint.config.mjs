import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "test-results/**",
    "playwright-report/**",
    "coverage/**",
    ".vercel/**",
    // Projet Android TWA généré : il a son propre outillage Gradle/ESLint
    // et ne fait pas partie de l'application Next.js.
    "android-twa/**",
    // Sorties de construction Cloudflare (`vite build` → `.vinext`, wrangler →
    // `.cloudflare`, prévisualisation → `dist`) : du JavaScript minifié, pas
    // du code source. Le lint n'a rien à y mesurer et ses règles y hurlent.
    ".vinext/**",
    ".cloudflare/**",
    "dist/**",
    // Adaptateurs locaux chargés par `require()` depuis des paquets tiers
    // (`@tailwindcss/node` exige `lightningcss`, Next exige `sharp`) : ils
    // sont en CommonJS par obligation, pas par goût. Voir `vendor/*/README.md`.
    "vendor/**",
    // Le code envoyé au navigateur est lu comme texte, jamais transpilé :
    // il est en ES5 volontairement (voir `lib/a11y/collect-in-page.js`).
    "lib/a11y/collect-in-page.js",
  ]),
  {
    // Les adaptateurs du magasin de démonstration portent la même
    // signature que le client Supabase : des paramètres qu'ils ignorent
    // font partie du contrat. Le tiret bas les distingue d'un oubli.
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // `react-hooks/set-state-in-effect` est arrivée avec react-hooks v7.
      // Elle signale tout `setState` *atteignable* depuis un effet, y compris
      // quand l'appel traverse une fonction `async` et que l'écriture a lieu
      // après un `await` — donc dans un callback, pas dans le rendu en cours.
      //
      // Les écrans de DevNet interrogent Supabase directement (décision : pas
      // de route handler), donc ils chargent au montage et posent leur état
      // dans la continuation asynchrone. C'est le motif que la règle vise le
      // moins, et le refuser imposerait un route handler ou un cache client
      // entier. On la garde en avertissement : le signal reste visible, mais
      // une pile de faux positifs ne casse plus `npm run lint`.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
]);

export default eslintConfig;
