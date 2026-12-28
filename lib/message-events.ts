/** Ce qui s'est passé dans un groupe, en une phrase. */
import type { DirectMessage } from "./types";

export const DURATIONS = [
  { seconds: 0, label: "Jamais", said: "a désactivé les messages éphémères" },
  { seconds: 3600, label: "1 heure", said: "a réglé les messages pour disparaître après 1 heure" },
  { seconds: 86_400, label: "24 heures", said: "a réglé les messages pour disparaître après 24 heures" },
  { seconds: 604_800, label: "7 jours", said: "a réglé les messages pour disparaître après 7 jours" },
  { seconds: 7_776_000, label: "90 jours", said: "a réglé les messages pour disparaître après 90 jours" },
] as const;

/** « 24 heures », ou rien si les messages restent. */
export const durationLabel = (seconds: number | undefined): string | null =>
  DURATIONS.find((one) => one.seconds === seconds && one.seconds > 0)?.label ?? null;

function list(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "quelqu'un";
  if (names.length > 4) return `${names.slice(0, 3).join(", ")} et ${names.length - 3} autres`;
  return `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`;
}

export function eventLine(
  event: Pick<DirectMessage, "event" | "author_id" | "author_name" | "event_targets" | "event_note">,
  names: ReadonlyMap<string, string>,
  me: string,
): string {
  const mine = event.author_id === me;
  const who = mine ? "Tu" : event.author_name || names.get(event.author_id) || "Quelqu'un";
  const have = mine ? "as" : "a";
  const targets = (event.event_targets ?? []).map((id) => (id === me ? "toi" : names.get(id) ?? "quelqu'un"));
  const target = list(targets);
  const note = event.event_note ?? "";
  switch (event.event) {
    case "cree": return `${who} ${have} créé le groupe « ${note} »`;
    case "ajoute": return targets.length === 1 && targets[0] === "toi" ? `${who} t'a ajouté` : `${who} ${have} ajouté ${target}`;
    case "rejoint": return `${who} ${have} rejoint le groupe avec le lien`;
    case "parti": return `${who} ${have} quitté le groupe`;
    case "retire": return `${who} ${have} retiré ${target}`;
    case "admin": return targets[0] === "toi" ? `${who} t'a nommé administrateur` : `${who} ${have} nommé ${target} administrateur`;
    case "plus_admin": return targets[0] === "toi" ? "Tu n'es plus administrateur" : `${target} n'est plus administrateur`;
    case "titre": return `${who} ${have} renommé le groupe « ${note} »`;
    case "photo": return `${who} ${have} changé la photo du groupe`;
    case "description": return `${who} ${have} changé la description du groupe`;
    case "duree": {
      const said = DURATIONS.find((one) => String(one.seconds) === note)?.said ?? "a changé la durée des messages";
      return `${who} ${mine ? said.replace(/^a /, "as ") : said}`;
    }
    case "epingle": return `${who} ${have} épinglé un message`;
    case "regles": return note === "admins" ? "Seuls les administrateurs peuvent écrire" : "Tout le monde peut écrire";
    default: return `${who} ${have} modifié le groupe`;
  }
}
