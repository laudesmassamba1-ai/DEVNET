/**
 * `npm run shift180:cle` : demande la clé Shift180, la range dans `.env.local`,
 * puis vérifie qu'elle ouvre bien les cours.
 *
 * La clé n'est jamais affichée, ni passée en argument : elle resterait dans
 * l'historique du terminal.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const FILE = process.env.SHIFT180_ENV_FILE ?? ".env.local";
const NAME = "SHIFT180_API_KEY";
const SHAPE = /^sh180_live_[0-9a-f]{8}_[0-9a-f]{48}$/;

function ask(question: string): Promise<string> {
  const line = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const hidden = line as unknown as { _writeToOutput: (text: string) => void };
  return new Promise((resolve) => {
    line.question(question, (answer) => {
      line.close();
      process.stdout.write("\n");
      resolve(answer.trim());
    });
    hidden._writeToOutput = () => {};
  });
}

async function main() {
  console.log("\nColle ta clé Shift180 ici (Ctrl + Maj + V, ou clic droit puis Coller), puis appuie sur Entrée.");
  console.log("Rien ne s'affiche quand tu colles : c'est normal.\n");
  for (;;) {
    const key = await ask("Clé : ");
    if (!key) {
      console.log("Rien reçu, je n'ai rien changé.");
      return;
    }
    if (!SHAPE.test(key)) {
      console.log("Ce n'est pas une clé Shift180 complète (elle commence par sh180_live_). Recommence, ou Entrée pour arrêter.\n");
      continue;
    }
    const before = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
    const row = new RegExp(`^${NAME}=.*$`, "m");
    const end = before && !before.endsWith("\n") ? "\n" : "";
    writeFileSync(FILE, row.test(before) ? before.replace(row, `${NAME}=${key}`) : `${before}${end}${NAME}=${key}\n`, { mode: 0o600 });
    console.log("Clé rangée. Je vérifie qu'elle ouvre les cours…\n");
    const env = { ...process.env };
    delete env[NAME];
    process.exitCode = spawnSync("npx", ["tsx", "scripts/check-shift180.ts"], { stdio: "inherit", env }).status ?? 1;
    return;
  }
}

void main();
