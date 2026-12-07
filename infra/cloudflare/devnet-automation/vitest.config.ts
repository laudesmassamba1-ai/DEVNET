/**
 * Configuration Vitest du Worker d'automatisation.
 *
 * L'intégration officielle Cloudflare exécute les tests dans le vrai runtime
 * Workers (Miniflare) : mêmes bindings, mêmes limites, même moteur. Le
 * wrangler.jsonc sert de source de configuration.
 */
import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    poolOptions: {
      workers: {
        // Les Workflows ne cohabitent pas avec le stockage isolé : le contrat
        // de test porte sur la logique, pas sur l'isolation de Miniflare.
        isolatedStorage: false,
        wrangler: { configPath: "./wrangler.jsonc" },
      },
    },
  },
});
