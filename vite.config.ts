import { defineConfig, type Plugin } from "vite";
import { fileURLToPath } from "node:url";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";

/**
 * Les fichiers de l'application importent `pg` (pool global). Dans le Worker,
 * ils reçoivent l'adaptateur Hyperdrive. L'adaptateur lui-même est laissé
 * intact : il importe le vrai `pg`.
 */
function workerPgAdapter(): Plugin {
  const adapter = fileURLToPath(new URL("./cf-pg-neon.ts", import.meta.url));
  return {
    name: "devnet-pg-worker-adapter",
    enforce: "pre",
    resolveId(source, importer) {
      if (source !== "pg") return null;
      if (importer && /cf-pg-neon\.ts(?:\?|$)/.test(importer)) return null;
      return adapter;
    },
  };
}

export default defineConfig({
  resolve: {
    alias: {
      "@napi-rs/image": fileURLToPath(new URL("./cf-native-image-stub.ts", import.meta.url)),
    },
  },
  plugins: [
    workerPgAdapter(),
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});