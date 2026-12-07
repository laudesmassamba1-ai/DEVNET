/**
 * Applique les migrations D1 avant la suite. `applyD1Migrations` consigne
 * les fichiers déjà passés : relancer les tests ne rejoue rien.
 */
import { applyD1Migrations, env } from "cloudflare:test";

type TestEnv = {
  AUTOMATION_DB: D1Database;
  TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
};

await applyD1Migrations((env as unknown as TestEnv).AUTOMATION_DB, (env as unknown as TestEnv).TEST_MIGRATIONS);
