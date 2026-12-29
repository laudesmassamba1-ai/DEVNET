import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { bindings, defineConfig, defineWorker } from "cf/config";

/*
 * Les secrets de production sont envoyés par `deploy --secrets-file`.
 * Le preview local, lui, a besoin de les retrouver dans le Worker :
 * `CF_PREVIEW=1` les injecte en texte, uniquement pour ce mode.
 */
const preview = process.env.CF_PREVIEW === "1";
const localEnv = preview
  ? Object.fromEntries(
      Object.entries(parse(readFileSync(".dev.vars", "utf8")))
        .map(([key, value]) => [key, bindings.text(value)]),
    )
  : {};

export default defineConfig({
  worker: defineWorker({
    name: "devnet",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-04",
    compatibilityFlags: ["nodejs_compat", "nodejs_compat_populate_process_env", "no_handle_cross_request_promise_resolution"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      /* Base PostgreSQL de production via Hyperdrive (pool côté Cloudflare). */
      HYPERDRIVE: bindings.hyperdrive({ id: "fb88396dfb2f4cc3ba4b67314c9ee316" }),
      ...localEnv,
    },
  }),
});
