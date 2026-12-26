import { expect, test, type Page } from "@playwright/test";
import { demoSession } from "./session";

/**
 * CR-04 — rien ne s'exécute sans un clic.
 *
 * Le worker d'exécution est le seul endroit où du code fourni par un
 * utilisateur tourne. Il ne doit pas être créé à l'ouverture de l'IDE :
 * ouvrir un projet est une lecture, pas une exécution.
 *
 * On compte les `Worker` du **moteur** : `createWorker` les construit depuis
 * un `blob:` dont la source lui est propre. Monaco crée les siens quand il
 * finit de charger, parfois après le relevé de départ : les compter faisait
 * échouer la porte selon la vitesse de la machine. Avant le clic, le compte
 * du moteur est donc zéro, exactement. Après, il augmente.
 */
async function workerCount(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { __engineWorkers?: number }).__engineWorkers ?? 0,
  );
}

test("CR-04 : aucune exécution avant le clic, une après", async ({ page }) => {
  await demoSession(page);

  // Compteur posé avant tout script de l'application.
  await page.addInitScript(() => {
    const w = window as unknown as { __engineWorkers: number };
    w.__engineWorkers = 0;
    // Les sources construites par `new Blob([...])`, pour reconnaître le moteur.
    const engineUrls = new Set<string>();
    const engineBlobs = new WeakSet<Blob>();
    const OriginalBlob = window.Blob;
    window.Blob = class extends OriginalBlob {
      constructor(parts?: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options);
        if (parts?.some((part) => typeof part === "string" && part.includes("const PYODIDE_VERSION"))) engineBlobs.add(this);
      }
    } as typeof Blob;
    const createObjectURL = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (object: Blob | MediaSource) => {
      const url = createObjectURL(object);
      if (object instanceof OriginalBlob && engineBlobs.has(object)) engineUrls.add(url);
      return url;
    };
    const Original = window.Worker;
    window.Worker = class extends Original {
      constructor(...args: ConstructorParameters<typeof Worker>) {
        super(...args);
        if (engineUrls.has(String(args[0]))) w.__engineWorkers += 1;
      }
    } as typeof Worker;
  });

  await page.goto("/ide/p-1", { waitUntil: "domcontentloaded" });

  const run = page.getByRole("button", { name: /^exécuter$/i }).first();
  await expect(run).toBeVisible({ timeout: 30_000 });

  await page.waitForTimeout(2_500);

  // Aucun worker supplémentaire, aucune sortie : l'IDE n'a rien lancé.
  expect(await workerCount(page), "un worker a été créé sans clic").toBe(0);
  await expect(
    page.getByText(/^terminé$/i).or(page.getByText(/^échec$/i)).or(page.getByText(/interrompue/i)),
  ).toHaveCount(0);

  await run.click();

  await expect
    .poll(() => workerCount(page), {
      message: "le clic sur « exécuter » n'a créé aucun worker",
      timeout: 20_000,
    })
    .toBeGreaterThan(0);

  // Une sortie existe : l'exécution a bien eu lieu, et elle est attribuable
  // au clic (elle n'existait pas deux secondes plus tôt).
  await expect(
    page.getByText(/^terminé$/i).or(page.getByText(/^échec$/i)).first(),
  ).toBeVisible({ timeout: 40_000 });
});
