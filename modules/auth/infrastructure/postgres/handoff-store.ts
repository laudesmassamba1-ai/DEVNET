/**
 * Le dépôt de session entre le navigateur et la coquille de bureau.
 *
 * Le problème qu'il résout : sur Linux et Windows, l'application charge
 * le **site déployé**, et Google refuse un OAuth dans une WebView
 * embarquée. Le bouton ouvre donc le navigateur du système — qui ne
 * partage aucun cookie avec la WebView. La session naissait dans le
 * navigateur et l'application restait déconnectée.
 *
 * Le chiffrement tient en deux secrets qui ne se croisent jamais :
 *
 *  - le **billet** (`id`) voyage dans l'URL, donc il est public par
 *    construction — la table n'en garde que le SHA-256 ;
 *  - le **verifier** ne quitte jamais la page : le serveur n'en garde
 *    que le SHA-256, et le réclame au moment du retrait. Une URL qui
 *    fuite (historique, capture d'écran) ne suffit donc à rien.
 *
 * Le jeton de session, lui, est stocké **scellé** (AES-GCM, clé
 * serveur) : lire la table ne donne aucune session utilisable.
 */
import { createHash, randomBytes } from "node:crypto";

import { decryptValue, encryptValue } from "@/lib/github/crypto";
import { AuthRepositoryError } from "@/modules/auth/ports/auth-repository";

/** Dix minutes : le temps de s'authentifier chez le fournisseur. */
const TICKET_TTL_MS = 10 * 60 * 1000;

/**
 * La seule dépendance de ce dépôt : une requête SQL. Elle est reçue en
 * argument, jamais importée. Importer la composition du fournisseur depuis
 * un adaptateur inversait la flèche (l'infrastructure tirait le conteneur),
 * et `test-boundaries` le refusait — à juste titre : l'adaptateur devenait
 * intestable sans monter le pool.
 */
export type HandoffQuery = <T extends Record<string, unknown> = Record<string, unknown>>(
  sql: string,
  values?: unknown[],
) => Promise<T[]>;

export type HandoffTicket = {
  /** Identifiant public, seul élément qui sort vers le navigateur. */
  id: string;
  /** Secret local : reste dans la page, réclamé au retrait. */
  verifier: string;
  expiresAt: Date;
};

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Ouvre un billet vide : il ne portera une session qu'au callback. */
export async function openHandoff(query: HandoffQuery): Promise<HandoffTicket> {
  const id = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TICKET_TTL_MS);

  try {
    await query(
      `insert into public.auth_handoffs (ticket_hash, verifier_hash, expires_at)
       values ($1, $2, $3)`,
      [sha256(id), sha256(verifier), expiresAt.toISOString()],
    );
  } catch (error) {
    throw new AuthRepositoryError("open-handoff", "42703", { cause: error });
  }

  return { id, verifier, expiresAt };
}

/**
 * Dépose la session derrière un billet existant.
 *
 * `returning` sert de garde : un billet inconnu, déjà servi ou périmé
 * n'est pas rempli, et le callback le sait au lieu de mentir au
 * navigateur.
 */
export async function depositSession(
  query: HandoffQuery,
  id: string,
  token: string,
  expiresAt: Date,
  secret: string,
): Promise<boolean> {
  if (!id) return false;
  try {
    const sealed = await encryptValue(
      secret,
      JSON.stringify({ token, expiresAt: expiresAt.toISOString() }),
    );
    const rows = await query<{ ticket_hash: string }>(
      `update public.auth_handoffs
          set sealed_token = $2
        where ticket_hash = $1
          and sealed_token is null
          and expires_at > now()
       returning ticket_hash`,
      [sha256(id), sealed],
    );
    return rows.length > 0;
  } catch (error) {
    throw new AuthRepositoryError("deposit-handoff", "42703", { cause: error });
  }
}

/**
 * Retire la session — une fois, et une seule.
 *
 * Le `delete … returning` est la course gagnée d'avance : deux onglets
 * qui rejouent le même retrait ne peuvent pas obtenir deux sessions,
 * puisque la seconde requête ne trouve plus la ligne.
 */
export async function redeemSession(
  query: HandoffQuery,
  id: string,
  verifier: string,
  secret: string,
): Promise<{ token: string; expiresAt: Date } | null> {
  if (!id || !verifier || id.length < 16 || verifier.length < 16) return null;
  try {
    const rows = await query<{ sealed_token: string }>(
      `delete from public.auth_handoffs
        where ticket_hash = $1
          and verifier_hash = $2
          and sealed_token is not null
          and expires_at > now()
       returning sealed_token`,
      [sha256(id), sha256(verifier)],
    );
    const row = rows[0];
    if (!row) return null;
    const opened = await decryptValue(secret, row.sealed_token);
    if (!opened) return null;
    const parsed = JSON.parse(opened) as { token?: unknown; expiresAt?: unknown };
    if (typeof parsed.token !== "string" || typeof parsed.expiresAt !== "string") {
      return null;
    }
    const expiresAt = new Date(parsed.expiresAt);
    if (Number.isNaN(expiresAt.getTime())) return null;
    return { token: parsed.token, expiresAt };
  } catch (error) {
    throw new AuthRepositoryError("redeem-handoff", "42703", { cause: error });
  }
}

/**
 * Le billet existe-t-il encore, et avec le bon verifier ?
 *
 * Sert à distinguer « la connexion n'est pas encore terminée » de « ce
 * billet n'existe plus » : la coquille doit pouvoir attendre sans
 * interroger indéfiniment un billet mort.
 */
export async function handoffAwaits(
  query: HandoffQuery,
  id: string,
  verifier: string,
): Promise<boolean> {
  if (!id || !verifier) return false;
  try {
    const rows = await query(
      `select 1 from public.auth_handoffs
        where ticket_hash = $1 and verifier_hash = $2 and expires_at > now()
        limit 1`,
      [sha256(id), sha256(verifier)],
    );
    return rows.length > 0;
  } catch {
    return false;
  }
}

/**
 * Ferme un billet que la connexion n'a pas pu remplir.
 *
 * Sans ça, la coquille attendrait dix minutes une session qui ne
 * viendra jamais ; en supprimant la ligne, son prochain appel répond
 * « perdu » et elle rend la main tout de suite.
 */
export async function cancelHandoff(query: HandoffQuery, id: string): Promise<void> {
  if (!id) return;
  try {
    await query("delete from public.auth_handoffs where ticket_hash = $1", [
      sha256(id),
    ]);
  } catch {
    // Le billet expirera de lui-même : rater cette purge ne bloque rien.
  }
}

/** Efface les billets morts : avant chaque ouverture, pas de cron. */
export async function pruneHandoffs(query: HandoffQuery): Promise<void> {
  try {
    await query("delete from public.auth_handoffs where expires_at < now()");
  } catch {
    // Une purge ratée n'ouvre rien : `expires_at > now()` refuse déjà les
    // billets périmés, la purge n'est qu'un ménage.
  }
}
