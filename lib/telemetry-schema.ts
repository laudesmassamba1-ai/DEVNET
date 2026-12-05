/**
 * Schéma de la télémétrie produit — partagé par le navigateur et l'API.
 *
 * Ce fichier est **pur** : aucun accès à `window`, aucun réseau, aucune
 * horloge implicite. C'est ce qui permet au collecteur du navigateur et à la
 * route d'ingestion d'appliquer exactement les mêmes règles de nettoyage, et
 * donc de ne pas se contredire sur ce qui est acceptable.
 *
 * Trois décisions :
 *
 *  - **Rien de personnel.** Aucun texte saisi, aucun e-mail, aucun pseudo
 *    n'est collecté par défaut. Les propriétés sont des étiquettes d'action,
 *    des durées et des noms d'écran.
 *  - **Les écrans sont normalisés.** `/u/laudes` et `/u/amina` deviennent le
 *    même écran `/u/:pseudo` : un tableau de bord par écran, pas un journal
 *    de visites nominatif.
 *  - **Les bornes sont dans le schéma, pas dans les composants.** Un client
 *    modifié ne peut pas envoyer un champ de 500 Ko : la route le coupe.
 */

export const TELEMETRY_KINDS = [
  "session",
  "screen",
  "action",
  "error",
  "performance",
  "network",
  "consent",
] as const;

export type TelemetryKind = (typeof TELEMETRY_KINDS)[number];

export type TelemetryValue = string | number | boolean;

export type TelemetryEvent = {
  id: string;
  kind: TelemetryKind;
  name: string;
  at: number;
  session: string;
  screen: string;
  props: Record<string, TelemetryValue>;
  /** Posé quand la route a accepté l'événement ; jamais envoyé au serveur. */
  sentAt?: number;
};

/** Un événement reçu par l'API : même forme, jamais de marque d'envoi. */
export type IncomingTelemetryEvent = Omit<TelemetryEvent, "sentAt">;

export const MAX_EVENT_NAME = 60;
export const MAX_PROP_COUNT = 12;
export const MAX_PROP_STRING = 160;
export const MAX_TELEMETRY_EVENTS = 400;

const NAME_PATTERN = /^[a-z0-9][a-z0-9_.:-]*$/i;
const PROP_KEY_PATTERN = /^[a-z0-9_.:-]{1,40}$/i;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Segments dynamiques connus : le parent donne le nom du paramètre.
 * `/u/amina` → `/u/:pseudo`, `/post/42` → `/post/:id`.
 */
const DYNAMIC_PARENT: Record<string, string> = {
  u: "pseudo",
  post: "id",
  projects: "id",
  groups: "id",
  communities: "slug",
  ide: "projet",
  stickers: "id",
};

/**
 * Un écran lisible et comparable entre utilisateurs.
 *
 * La fonction est volontairement *plus prudente que nécessaire* : un segment
 * numérique ou un UUID devient `:id` même sans préfixe connu. Un faux `:id`
 * coûte une ligne indistincte dans un tableau ; un vrai nom laissé passer
 * coûte la vie privée d'une personne.
 */
export function redactScreen(pathname: string): string {
  const clean = (pathname || "/").split("?")[0].split("#")[0];
  const parts = clean.split("/").filter(Boolean).slice(0, 6);
  if (parts.length === 0) return "/";

  const out: string[] = [];
  parts.forEach((part, index) => {
    if (index === 0) {
      out.push(part.slice(0, 40));
      return;
    }
    const parent = parts[index - 1];
    if (/^\d+$/.test(part) || UUID_PATTERN.test(part)) {
      out.push(":id");
      return;
    }
    if (clean.startsWith("/github/")) {
      out.push(":repo");
      return;
    }
    if (parent && DYNAMIC_PARENT[parent]) {
      out.push(`:${DYNAMIC_PARENT[parent]}`);
      return;
    }
    out.push(part.slice(0, 40));
  });
  return `/${out.join("/")}`;
}

/** Un nom d'événement borné et filtrable ; le repli reste comptabilisable. */
export function cleanEventName(value: string): string {
  const name = String(value ?? "").trim().slice(0, MAX_EVENT_NAME);
  return NAME_PATTERN.test(name) ? name : "ui.event";
}

/**
 * Propriétés nettoyées : clés stables, valeurs primitives et bornées.
 *
 * Les objets et tableaux sont ignorés plutôt qu'aplatis : un objet imbriqué
 * est le chemin par lequel un formulaire entier finit dans un journal.
 */
export function cleanTelemetryProps(input: unknown): Record<string, TelemetryValue> {
  const out: Record<string, TelemetryValue> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;

  let kept = 0;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (kept >= MAX_PROP_COUNT) break;
    if (!PROP_KEY_PATTERN.test(key)) continue;

    if (typeof value === "string") {
      const text = value.replace(/\s+/g, " ").trim().slice(0, MAX_PROP_STRING);
      if (text) {
        out[key] = text;
        kept += 1;
      }
    } else if (typeof value === "number" && Number.isFinite(value)) {
      out[key] = Math.round(value * 100) / 100;
      kept += 1;
    } else if (typeof value === "boolean") {
      out[key] = value;
      kept += 1;
    }
  }
  return out;
}

/**
 * Valide un événement venu du réseau.
 *
 * `at` est ramené dans une fenêtre de ±24 h : une horloge d'appareil fausse
 * déformerait les séries quotidiennes, et une date en 2038 n'a pas à créer
 * un point sur le tableau de bord.
 */
export function parseTelemetryEvent(
  raw: unknown,
  now: number,
): IncomingTelemetryEvent | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;

  const kind =
    typeof record.kind === "string" &&
    (TELEMETRY_KINDS as readonly string[]).includes(record.kind)
      ? (record.kind as TelemetryKind)
      : null;
  if (!kind) return null;

  const id = typeof record.id === "string" ? record.id.slice(0, 64) : "";
  const session = typeof record.session === "string" ? record.session.slice(0, 64) : "";
  if (!id || !session) return null;

  const rawAt = typeof record.at === "number" && Number.isFinite(record.at) ? record.at : now;
  const at = Math.min(Math.max(Math.round(rawAt), now - 86_400_000), now + 60_000);
  const screen = redactScreen(
    typeof record.screen === "string" ? record.screen : "/",
  );

  return {
    id,
    kind,
    name: cleanEventName(typeof record.name === "string" ? record.name : ""),
    at,
    session,
    screen,
    props: cleanTelemetryProps(record.props),
  };
}
