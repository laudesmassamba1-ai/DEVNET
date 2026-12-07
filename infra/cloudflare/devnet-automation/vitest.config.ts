/**
 * Configuration Vitest du Worker d'automatisation.
 *
 * L'intégration officielle Cloudflare exécute les tests dans le vrai runtime
 * Workers (Miniflare) : mêmes bindings, mêmes limites, même moteur. Le
 * wrangler.jsonc sert de source de configuration, et les migrations D1 sont
 * appliquées au démarrage — tester contre un schéma absent ne prouverait rien.
 */
import { defineWorkersConfig, readD1Migrations } from "@cloudflare/vitest-pool-workers/config";

const migrations = await readD1Migrations("./migrations");

export default defineWorkersConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["./tests/apply-migrations.ts"],
    poolOptions: {
      workers: {
        // Les Workflows ne cohabitent pas avec le stockage isolé : le contrat
        // de test porte sur la logique, pas sur l'isolation de Miniflare.
        isolatedStorage: false,
        miniflare: {
          bindings: { TEST_MIGRATIONS: migrations },
        },
        wrangler: { configPath: "./wrangler.jsonc" },
      },
    },
  },
});
