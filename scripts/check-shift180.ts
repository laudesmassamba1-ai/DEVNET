/**
 * `npm run shift180:check` : les accès Shift180 fonctionnent-ils ?
 *
 * Lit le catalogue par chaque accès posé et dit ce qui revient. N'affiche
 * jamais un secret ni un jeton, et n'écrit rien.
 */
import { catalogConfig, readCatalogOnce } from "../lib/shift180/catalog";
import { loadEnvFiles } from "./db/lib";

async function main() {
  loadEnvFiles();
  const config = catalogConfig();
  if (!config) {
    console.log("Shift180 n'est pas branché. Lance `npm run shift180:cle` et colle ta clé sh180_live_…");
    process.exitCode = 1;
    return;
  }
  const ways = [
    ["Enflesh API", config.app ? { app: config.app, key: null } : null],
    ["Clé historique", config.key ? { app: null, key: config.key } : null],
  ] as const;
  let works = false;
  for (const [name, one] of ways) {
    /* Un seul accès suffit : celui qui manque n'est pas une erreur. */
    if (!one) continue;
    const days = await readCatalogOnce(one);
    if (!days?.length) {
      console.log(`${name} : ${days ? "répond, mais sans aucun jour publié" : "ne fonctionne pas"}`);
      continue;
    }
    works = true;
    const months = new Set(days.map((day) => day.monthNumber)).size;
    const points = days.reduce((sum, day) => sum + day.checklist.length, 0);
    console.log(`${name} : ${days.length} jours, ${months} mois, ${points} points à cocher. Premier jour : ${days[0].title}`);
  }
  console.log(works ? "\nShift180 est branché. Tu n'as rien d'autre à coller." : "\nShift180 refuse cet accès. Vérifie la clé, puis relance `npm run shift180:cle`.");
  if (!works) process.exitCode = 1;
}

void main();
