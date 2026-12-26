/**
 * L'agenda (migration 112) — API publique.
 *
 * Un rendez-vous est une ligne `events`, une inscription une ligne
 * `event_attendees`. La démo rejoue les mêmes tables.
 */
import { api } from "@/lib/api/client";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import type { AgendaEvent, EventKind, EventRow, UserLite } from "@/lib/types";

type EventLine = EventRow & { host: UserLite | null; project: AgendaEvent["project"] };
const EVENT_SELECT = `*, host:users(${AUTHOR_COLUMNS}), project:projects(id, name)`;

/**
 * Les rendez-vous qui ne sont pas finis, du plus proche au plus lointain.
 *
 * Une tâche en retard ne disparaît pas parce que son heure est passée : elle
 * reste là tant qu'elle n'est pas cochée.
 */
export async function fetchAgenda(me?: string | null): Promise<{ events: AgendaEvent[]; error: string | null }> {
  const now = new Date().toISOString();
  const [coming, late] = await Promise.all([
    api.from("events").select(EVENT_SELECT).gt("ends_at", now).order("starts_at", { ascending: true }).limit(100),
    me
      ? api
          .from("events")
          .select(EVENT_SELECT)
          .eq("host_id", me)
          .eq("kind", "tache")
          .is("done_at", null)
          .lte("ends_at", now)
          .order("starts_at", { ascending: true })
          .limit(50)
      : null,
  ]);
  if (coming.error) return { events: [], error: coming.error.message };
  const rows = [
    ...((late?.data as EventLine[] | null | undefined) ?? []),
    ...((coming.data as EventLine[] | null) ?? []),
  ];
  if (rows.length === 0) return { events: [], error: null };

  const { data: going, error: goingError } = await api
    .from("event_attendees")
    .select(`event_id, user_id, created_at, user:users(${AUTHOR_COLUMNS})`)
    .in("event_id", rows.map((row) => row.id));
  if (goingError) return { events: [], error: goingError.message };

  const byEvent = new Map<string, UserLite[]>();
  for (const line of (going as { event_id: string; user: UserLite | null }[] | null) ?? []) {
    if (line.user) byEvent.set(line.event_id, [...(byEvent.get(line.event_id) ?? []), line.user]);
  }
  return {
    events: rows.map((row) => ({ ...row, attendees: byEvent.get(row.id) ?? [] })),
    error: null,
  };
}

export type NewEvent = {
  title: string;
  kind: EventKind;
  startsAt: Date;
  minutes: number;
  place: string;
  url: string;
  description: string;
  visibility?: "prive" | "public";
  projectId?: string | null;
  repo?: string;
};

/** `proprietaire/depot`, ou l'adresse GitHub complète : on garde la forme courte. */
export function cleanRepo(raw: string): string {
  return raw
    .trim()
    .replace(/^https:\/\/github\.com\//i, "")
    .replace(/\.git$|\/+$/g, "");
}

/** Ce qui empêche d'annoncer, ou `null` si tout est bon. */
export function eventProblem(event: NewEvent, now = new Date()): string | null {
  if (event.title.trim().length < 3) return "Donne un titre d'au moins 3 caractères";
  if (Number.isNaN(event.startsAt.getTime())) return "Choisis une date et une heure";
  if (event.startsAt <= now) return "Choisis une date à venir";
  if (event.url.trim() && !/^https:\/\/\S+$/.test(event.url.trim())) return "Le lien doit commencer par https://";
  const repo = cleanRepo(event.repo ?? "");
  if (repo && !/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(repo)) return "Écris le dépôt sous la forme proprietaire/depot";
  // Un direct a lieu ici, une tâche se fait où l'on veut.
  if (event.kind === "direct" || event.kind === "tache") return null;
  if (!event.place.trim() && !event.url.trim()) return "Indique un lieu ou un lien";
  return null;
}

export async function createEvent(
  hostId: string,
  event: NewEvent,
): Promise<{ id: string | null; error: string | null }> {
  const { data, error } = await api
    .from("events")
    .insert({
      host_id: hostId,
      title: event.title.trim().slice(0, 90),
      kind: event.kind,
      starts_at: event.startsAt.toISOString(),
      ends_at: new Date(event.startsAt.getTime() + event.minutes * 60_000).toISOString(),
      place: event.place.trim().slice(0, 120),
      url: event.url.trim() || null,
      description: event.description.trim().slice(0, 1000),
      visibility: event.visibility ?? (event.kind === "tache" ? "prive" : "public"),
      project_id: event.projectId || null,
      repo: cleanRepo(event.repo ?? ""),
    })
    .select("id")
    .single();
  if (error) return { id: null, error: error.message };
  const id = (data as { id: string }).id;
  // Qui annonce vient : l'hôte est inscrit d'office. Une tâche n'a pas d'invités.
  if (event.kind !== "tache") await setGoing(id, hostId, true);
  return { id, error: null };
}

/** Coche ou décoche une tâche. */
export async function setDone(eventId: string, done: boolean): Promise<{ error: string | null }> {
  const { error } = await api
    .from("events")
    .update({ done_at: done ? new Date().toISOString() : null })
    .eq("id", eventId);
  return { error: error?.message ?? null };
}

/** Relie un direct programmé au salon qui vient de s'ouvrir. */
export async function linkLive(eventId: string, liveId: string): Promise<{ error: string | null }> {
  const { error } = await api.from("events").update({ live_id: liveId }).eq("id", eventId);
  return { error: error?.message ?? null };
}

/** Un direct programmé s'ouvre un quart d'heure avant l'heure dite. */
export function canStart(event: Pick<EventRow, "kind" | "starts_at" | "ends_at">, now = Date.now()): boolean {
  return (
    event.kind === "direct" &&
    now >= Date.parse(event.starts_at) - 15 * 60_000 &&
    now < Date.parse(event.ends_at)
  );
}

/** S'inscrire, ou se désinscrire. */
export async function setGoing(eventId: string, me: string, going: boolean): Promise<{ error: string | null }> {
  const { error } = going
    ? await api.from("event_attendees").insert({ event_id: eventId, user_id: me })
    : await api.from("event_attendees").delete().eq("event_id", eventId).eq("user_id", me);
  // Déjà inscrit (deux onglets) : le résultat voulu est atteint.
  if (error && going && /duplicate key|23505/i.test(error.message)) return { error: null };
  return { error: error?.message ?? null };
}

/** Annule un rendez-vous. La base n'accepte que son hôte. */
export async function cancelEvent(eventId: string): Promise<{ error: string | null }> {
  const { error } = await api.from("events").delete().eq("id", eventId);
  return { error: error?.message ?? null };
}

const icsDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");
const icsText = (text: string) =>
  text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Le rendez-vous au format iCalendar, pour l'agenda du téléphone. */
export function toIcs(event: EventRow, now = new Date()): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DevNet//Agenda//FR",
    "BEGIN:VEVENT",
    `UID:${event.id}@devnet`,
    `DTSTAMP:${icsDate(now.toISOString())}`,
    `DTSTART:${icsDate(event.starts_at)}`,
    `DTEND:${icsDate(event.ends_at)}`,
    `SUMMARY:${icsText(event.title)}`,
    ...(event.place ? [`LOCATION:${icsText(event.place)}`] : []),
    ...(event.url ? [`URL:${event.url}`] : []),
    ...(event.description ? [`DESCRIPTION:${icsText(event.description)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

/** `2026-12-26`, à l'heure du lecteur. */
export function dayKey(date: Date | string): string {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
