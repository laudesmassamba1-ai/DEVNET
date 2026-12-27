/**
 * Le compte Shift180 d'un membre, côté serveur.
 *
 * Le membre crée un code de six signes dans Shift180 et le donne ici : ce code
 * est son accord. DevNet l'échange avec sa clé, puis lit l'avancement de ce
 * membre, et de lui seul. Shift180 ne connaît que son identifiant DevNet.
 *
 * L'écriture demande un droit que Shift180 accorde à part (`progress:write`) :
 * tant qu'il manque, la réponse est `refused` et DevNet garde son avancement.
 */
import type { CatalogConfig } from "@/lib/shift180/catalog";

type Key = NonNullable<CatalogConfig["key"]>;
export type AccountProblem = "code" | "unlinked" | "refused" | "down";
export type AccountAnswer<T> = { ok: true; value: T } | { ok: false; problem: AccountProblem };

/** Les codes Shift180 évitent I, O, 0 et 1, trop faciles à confondre. */
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export function readCode(raw: unknown): string | null {
  const code = typeof raw === "string" ? raw.replace(/[\s-]/g, "").toUpperCase() : "";
  return CODE.test(code) ? code : null;
}

/** `{ "1": date }` : on ne garde que de vrais jours et de vraies dates passées. */
export function readDone(body: unknown, now = Date.now()): Record<number, string> {
  const raw = (body as { completedAtByDay?: unknown } | null)?.completedAtByDay;
  const out: Record<number, string> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [name, value] of Object.entries(raw)) {
    const day = Number(name);
    const at = typeof value === "string" ? Date.parse(value) : NaN;
    if (Number.isInteger(day) && day >= 1 && day <= 180 && Number.isFinite(at)) out[day] = new Date(Math.min(at, now)).toISOString();
  }
  return out;
}

async function ask(key: Key, method: string, path: string, body?: unknown): Promise<{ status: number; body: unknown }> {
  try {
    const response = await fetch(`${key.url}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${key.key}`,
        ...(key.publishable ? { apikey: key.publishable } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  } catch {
    return { status: 0, body: null };
  }
}

const fail = (status: number, missing: AccountProblem): { ok: false; problem: AccountProblem } => ({
  ok: false,
  problem: status === 401 || status === 403 ? "refused" : status === 400 || status === 404 ? missing : "down",
});

export async function linkAccount(key: Key, user: string, code: string): Promise<AccountAnswer<null>> {
  const { status } = await ask(key, "POST", "/links", { externalUserId: user, code });
  return status === 200 ? { ok: true, value: null } : fail(status, "code");
}

export async function readAccount(key: Key, user: string): Promise<AccountAnswer<Record<number, string>>> {
  const { status, body } = await ask(key, "GET", `/users/${encodeURIComponent(user)}/progress`);
  return status === 200 ? { ok: true, value: readDone(body) } : fail(status, "unlinked");
}

export async function unlinkAccount(key: Key, user: string): Promise<AccountAnswer<null>> {
  const { status } = await ask(key, "DELETE", `/links/${encodeURIComponent(user)}`);
  return status === 200 ? { ok: true, value: null } : fail(status, "unlinked");
}

/** `positions` : les points de ce jour chez Shift180, tous cochés pour valider. */
export async function writeDay(key: Key, user: string, day: number, completed: boolean, positions: number[]): Promise<AccountAnswer<null>> {
  const path = `/users/${encodeURIComponent(user)}/progress/${day}`;
  const { status } = completed
    ? await ask(key, "PUT", path, { completed: true, ...(positions.length ? { checklistState: Object.fromEntries(positions.map((one) => [String(one), true])) } : {}) })
    : await ask(key, "DELETE", path);
  return status === 200 ? { ok: true, value: null } : fail(status, "unlinked");
}
