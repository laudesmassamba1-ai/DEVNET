/**
 * La connexion Google/GitHub depuis la coquille de bureau.
 *
 * Une WebView embarquée ne peut pas faire d'OAuth : Google refuse
 * explicitement ce contexte, et le navigateur qu'on ouvrirait à sa place
 * garderait la session pour lui. Le lien est donc double, et c'est ce
 * module qui le tient :
 *
 *  1. la page demande un billet au serveur (identifiant public + verifier
 *     qui ne quitte jamais la page) ;
 *  2. elle ouvre le navigateur du système sur le départ OAuth, billet en
 *     paramètre ;
 *  3. le callback dépose la session derrière ce billet ;
 *  4. la page retire la session — et le `Set-Cookie` arrive **ici**, dans
 *     la WebView, puisque l'appel part de cette origine.
 *
 * Aucun schéma d'URL personnalisé, aucune fenêtre de dialogue native : le
 * même code marche sous Linux et sous Windows.
 */
import { focusWindow, openExternal } from "@/lib/desktop";

export type DesktopOAuthProvider = "google" | "github";

export type DesktopOAuthResult =
  | { ok: true }
  | { ok: false; reason: "cancelled" | "expired" | "unavailable" };

/** Le temps laissé à la personne pour s'authentifier chez le fournisseur. */
const WAIT_MS = 10 * 60 * 1000;

/** Cadence de retrait : rapide au début, patiente ensuite. */
const POLL_MS = 1500;

type Ticket = { id: string; verifier: string; url: string };

async function requestTicket(
  provider: DesktopOAuthProvider,
  next: string,
): Promise<Ticket | null> {
  try {
    const response = await fetch("/api/auth/desktop/ticket", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider, next }),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const body = (await response.json()) as Partial<Ticket>;
    if (!body.id || !body.verifier || !body.url) return null;
    return { id: body.id, verifier: body.verifier, url: body.url };
  } catch {
    return null;
  }
}

type Claim = { status?: string };

async function claim(ticket: Ticket): Promise<Claim> {
  try {
    const response = await fetch("/api/auth/desktop/redeem", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: ticket.id, verifier: ticket.verifier }),
      credentials: "same-origin",
      cache: "no-store",
    });
    return (await response.json()) as Claim;
  } catch {
    // Un aller-retour raté n'est pas un échec : on réessaie au tour suivant.
    return { status: "pending" };
  }
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });
}

/**
 * Lance la connexion et attend que la session arrive dans la WebView.
 *
 * La promesse se résout quand le cookie est posé (`ok`), quand la
 * personne annule, quand le billet meurt, ou au bout de dix minutes.
 */
export async function startDesktopOAuth(
  provider: DesktopOAuthProvider,
  next: string,
  signal?: AbortSignal,
): Promise<DesktopOAuthResult> {
  const ticket = await requestTicket(provider, next);
  if (!ticket) return { ok: false, reason: "unavailable" };

  const opened = await openExternal(ticket.url);
  if (!opened) return { ok: false, reason: "unavailable" };

  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    await wait(POLL_MS, signal);
    if (signal?.aborted) return { ok: false, reason: "cancelled" };

    const result = await claim(ticket);
    if (signal?.aborted) return { ok: false, reason: "cancelled" };
    if (result.status === "granted") {
      void focusWindow();
      return { ok: true };
    }
    if (result.status === "lost") return { ok: false, reason: "expired" };
  }
  return { ok: false, reason: "expired" };
}
