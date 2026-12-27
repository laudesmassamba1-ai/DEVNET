/**
 * `npm run test:cours` : chaque exercice est faisable, et rien n'est donné.
 *
 * Dans un vrai navigateur, la solution doit réussir toutes les vérifications et
 * le code de départ doit en rater au moins une. `test:cours 61 90` : une plage.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { pageFor } from "../lib/cours/page";
import { inspect, nodePage, openShell, type } from "../lib/cours/terminal";
import { allDays, buildEngine } from "./build-cours";

type Answer = { done: boolean; results: { nom: string; ok: boolean; dit?: string }[]; lines: string[] };
const ENGINE = "http://atelier.test/atelier.js";

async function main() {
  const [from = 1, to = 180] = process.argv.slice(2).map(Number);
  const days = allDays();
  assert.equal(new Set(days.map((one) => one.day)).size, days.length, "un jour en double");
  const temp = mkdtempSync(join(tmpdir(), "cours-"));
  buildEngine(join(temp, "atelier.js"));
  const engine = readFileSync(join(temp, "atelier.js"), "utf8");
  rmSync(temp, { recursive: true });

  const browser = await chromium.launch();
  const wrong: string[] = [];
  const queue = days.filter((one) => one.day >= from && one.day <= to);
  const total = queue.length;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      const page = await browser.newPage();
      await page.route("http://atelier.test/**", (route) => (route.request().url() === ENGINE ? route.fulfill({ contentType: "text/javascript", body: engine }) : route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Atelier</title>" })));
      /* tsx nomme les fonctions avec `__name` ; la page ne le connaît pas. */
      await page.addInitScript("globalThis.__name = (one) => one");
      await page.goto("http://atelier.test/");
      const play = (html: string): Promise<Answer> =>
        page.evaluate(
          (srcdoc) =>
            new Promise<Answer>((resolve) => {
              const frame = Object.assign(document.createElement("iframe"), { srcdoc, width: "900", height: "700" });
              frame.setAttribute("sandbox", "allow-scripts allow-forms");
              const lines: string[] = [];
              const end = (done: boolean, results: Answer["results"] = []) => {
                removeEventListener("message", hear);
                clearTimeout(late);
                frame.remove();
                resolve({ done, results, lines });
              };
              const hear = ({ source, data }: MessageEvent) => {
                if (source !== frame.contentWindow) return;
                if (data.kind === "fini") end(true, data.results);
                else if (data.kind === "casse") end(false);
                else lines.push(data.text);
              };
              const late = setTimeout(() => end(false), 15000);
              addEventListener("message", hear);
              document.body.append(frame);
            }),
          html,
        );
      for (let one = queue.shift(); one; one = queue.shift()) {
        const { day, exercise } = one;
        const tries: Answer[] = [];
        for (const code of [exercise.solution, exercise.start]) {
          if (exercise.kind === "terminal") {
            let shell = await openShell(exercise.before);
            const lines: string[] = [];
            for (const line of code.split("\n").filter(Boolean)) {
              const reply = await type(shell, line.replace(/\\n/g, "\n"), async (files, entry, env) => {
                const ran = await play(nodePage(files, entry, env, ENGINE));
                return { lines: ran.lines, failed: !ran.done };
              });
              shell = reply.shell;
              if (reply.bad) lines.push(`${line} → ${reply.out}`);
            }
            tries.push({ done: true, results: inspect(shell, exercise.tests), lines });
          } else {
            tries.push(await pageFor(exercise, code, ENGINE).then(play, (error: Error) => ({ done: false, results: [], lines: [error.message] })));
          }
        }
        const [good, start] = tries;
        const failed = good.results.filter((each) => !each.ok);
        if (!good.done || !good.results.length || failed.length) wrong.push(`Jour ${day}, solution : ${failed.map((each) => `${each.nom} (${each.dit ?? "non"})`).join(" ; ") || "ne va pas au bout"} ${good.lines.slice(-3).join(" / ")}`);
        if (start.done && start.results.every((each) => each.ok)) wrong.push(`Jour ${day} : le code de départ réussit déjà.`);
      }
    }),
  );
  await browser.close();
  assert.equal(wrong.length, 0, `\n${wrong.sort().join("\n")}`);
  console.log(`${total} exercices : chaque solution réussit, aucun départ ne suffit.`);
}
main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
