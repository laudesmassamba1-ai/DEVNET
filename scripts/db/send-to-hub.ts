import { readFileSync } from "node:fs";
import { askHub, HubRefusal, safe, type Hub } from "../../lib/kichub-hq";

interface Archive { path: string; name: string; size: number; sha256: string }
interface Slot {
  id: string;
  rangee: boolean;
  envoi: { method: "PUT"; url: string; headers?: Record<string, string> } | null;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Réseau coupé, hub qui se réveille ou stockage chargé : on insiste. Un refus net, non. */
async function insist<T>(step: () => Promise<T>, waitMs: number): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await step();
    } catch (error) {
      const final = error instanceof HubRefusal && error.status < 500 && error.status !== 409;
      if (final || attempt === 4) throw error;
      await pause(waitMs * attempt);
    }
  }
}

/**
 * Envoie l'archive déjà chiffrée à KICHUB HQ : le hub donne une adresse d'envoi à
 * usage court, puis relit le fichier et compare son empreinte. Rien n'est tenu
 * pour sauvegardé avant cette réponse.
 */
export async function sendToHub(to: Hub, archive: Archive, waitMs = 3_000): Promise<void> {
  const origine = process.env.GITHUB_ACTIONS ? "github" : "ordinateur";
  const announce = { nom: archive.name, taille: archive.size, sha256: archive.sha256, origine };
  const slot = await insist(async () => {
    const given = await askHub<Slot>(to, "/depot", { body: announce, timeoutMs: 45_000 });
    if (given.rangee) return given;
    if (!given.envoi || !safe(given.envoi.url)) throw new HubRefusal(400, "adresse d'envoi inattendue");
    const put = await fetch(given.envoi.url, {
      method: given.envoi.method,
      headers: given.envoi.headers,
      body: new Uint8Array(readFileSync(archive.path)),
      signal: AbortSignal.timeout(10 * 60_000),
    });
    if (!put.ok) throw new HubRefusal(put.status >= 500 ? put.status : 503, `le stockage du hub a répondu HTTP ${put.status}`);
    return given;
  }, waitMs);
  if (slot.rangee) return;
  await insist(() => askHub(to, `/depot/${slot.id}/verifier`, { body: {}, timeoutMs: 5 * 60_000 }), waitMs);
}
