/**
 * Lien avec KICHUB HQ, qui garde les sauvegardes de DevNet.
 *
 * Le jeton permet de déposer une archive et de lire leur état. Il ne permet ni
 * d'en télécharger une ni d'en supprimer : ça, seul le Super Admin du hub le peut.
 */
export interface Hub {
  /** `https://…/api/sauvegardes/devnet`, sans barre finale. */
  base: string;
  token: string;
}

export function hub(env: Record<string, string | undefined> = process.env): Hub | null {
  const address = env.KICHUB_HQ_API_URL?.trim().replace(/\/+$/, "").replace(/\/api$/, "");
  const token = env.KICHUB_HQ_BACKUP_TOKEN?.trim();
  if (!address || !token || !safe(address)) return null;
  return { base: `${address}/api/sauvegardes/devnet`, token };
}

/** Une archive et un jeton ne partent que chiffrés en route, sauf vers cet ordinateur. */
export function safe(address: string): boolean {
  try {
    const url = new URL(address);
    return url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname));
  } catch {
    return false;
  }
}

export async function askHub<T>(to: Hub, path: string, init: { body?: unknown; timeoutMs: number }): Promise<T> {
  const response = await fetch(`${to.base}${path}`, {
    method: init.body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${to.token}`, ...(init.body === undefined ? {} : { "content-type": "application/json" }) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(init.timeoutMs),
    redirect: "error",
    cache: "no-store",
  });
  const said = (await response.json().catch(() => null)) as (T & { erreur?: string }) | null;
  if (!response.ok || !said) throw new HubRefusal(response.status, said?.erreur ?? `HTTP ${response.status}`);
  return said;
}

export class HubRefusal extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}
