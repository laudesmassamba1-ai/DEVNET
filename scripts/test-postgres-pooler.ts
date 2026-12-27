/**
 * Le site doit passer par le port « transaction » du pooler Supabase : en mode
 * session, 15 clients suffisent à faire répondre une erreur à tout le site.
 *
 * Usage : npx tsx scripts/test-postgres-pooler.ts
 */
import assert from "node:assert/strict";
import { transactionPoolerUrl } from "../platform/infrastructure/postgres/tls";

const pooler = "aws-1-eu-west-1.pooler.supabase.com";

const moved = new URL(transactionPoolerUrl(`postgres://role.ref:a%40b%2Fc@${pooler}:5432/postgres?sslmode=require`));
assert.equal(moved.port, "6543", "le mode session devient le mode transaction");
assert.equal(decodeURIComponent(moved.password), "a@b/c", "le mot de passe est conservé");
assert.equal(moved.username, "role.ref");
assert.equal(moved.search, "?sslmode=require", "le chiffrement demandé est conservé");
assert.equal(new URL(transactionPoolerUrl(`postgres://r:p@${pooler}/postgres`)).port, "6543", "port implicite");

for (const untouched of [
  `postgres://r:p@${pooler}:6543/postgres`,
  "postgres://r:p@db.ref.supabase.co:5432/postgres",
  "postgresql://r:p@ep-x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require",
  "postgresql://postgres:test@localhost:5432/devnet",
  "postgres://r:p@pooler.supabase.com.exemple.test:5432/postgres",
]) {
  assert.equal(transactionPoolerUrl(untouched), untouched);
}

console.log("✓ pooler Supabase : le site utilise le mode transaction");
