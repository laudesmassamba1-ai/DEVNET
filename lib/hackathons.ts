/** Les équipes d'un hackathon (migration 129). L'événement vit dans l'agenda. */
import { api, usingDemoData } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import type { EventRow, UserLite } from "@/lib/types";

export type Team = {
  id: string; event_id: string; owner_id: string; name: string; pitch: string; seats: number; open: boolean;
  project_id: string | null; demo_url: string | null; submitted_at: string | null; rank: number | null;
  project: { id: string; name: string } | null; members: UserLite[];
};
export type Hackathon = EventRow & { host: UserLite | null };
const EVENT = `*, host:users(${AUTHOR_COLUMNS})`;
export const RANKS = ["", "Premier", "Deuxième", "Troisième"];

export type Stage = "avant" | "pendant" | "fini";
export const stageOf = (event: Pick<EventRow, "starts_at" | "ends_at">, now = Date.now()): Stage =>
  now < Date.parse(event.starts_at) ? "avant" : now < Date.parse(event.ends_at) ? "pendant" : "fini";

export async function fetchHackathons(): Promise<{ events: Hackathon[]; error: string | null }> {
  if (usingDemoData()) return { events: [], error: null };
  const { data, error } = await api.from("events").select(EVENT).eq("kind", "hackathon").order("starts_at", { ascending: false }).limit(60);
  return { events: (data as Hackathon[] | null) ?? [], error: error?.message ?? null };
}
export async function fetchHackathon(id: string): Promise<{ event: Hackathon; teams: Team[] } | null> {
  const [event, teams] = await Promise.all([
    api.from("events").select(EVENT).eq("id", id).maybeSingle(),
    api.from("event_teams").select("*, project:projects(id, name)").eq("event_id", id).order("created_at", { ascending: true }),
  ]);
  if (!event.data || (event.data as EventRow).kind !== "hackathon") return null;
  const rows = (teams.data as Omit<Team, "members">[] | null) ?? [];
  const { data } = rows.length
    ? await api.from("event_team_members").select(`team_id, joined_at, user:users(${AUTHOR_COLUMNS})`).in("team_id", rows.map((one) => one.id)).order("joined_at", { ascending: true })
    : { data: [] };
  const links = (data as { team_id: string; user: UserLite | null }[] | null) ?? [];
  return {
    event: event.data as Hackathon,
    teams: rows
      .map((one) => ({ ...one, members: links.filter((link) => link.team_id === one.id && link.user).map((link) => link.user!) }))
      .sort((a, b) => (a.rank ?? 9) - (b.rank ?? 9)),
  };
}
export async function createTeam(event: string, me: string, values: { name: string; pitch: string; seats: number }): Promise<string | null> {
  const { error } = await api.from("event_teams").insert({ event_id: event, owner_id: me, name: values.name.trim(), pitch: values.pitch.trim(), seats: values.seats });
  return error?.message ?? null;
}
export async function setTeamOpen(id: string, open: boolean): Promise<string | null> {
  const { error } = await api.from("event_teams").update({ open }).eq("id", id);
  return error?.message ?? null;
}
export async function dropTeam(id: string): Promise<string | null> {
  const { error } = await api.from("event_teams").delete().eq("id", id);
  return error?.message ?? null;
}
export async function leaveTeam(team: string, user: string): Promise<string | null> {
  const { error } = await api.from("event_team_members").delete().eq("team_id", team).eq("user_id", user);
  return error?.message ?? null;
}
const plain = (run: Promise<{ error: string | null }>) => run.then((res) => res.error);
export const joinTeam = (team: string) => plain(call("join_team", { p_team: team }));
export const submitTeam = (team: string, project: string | null, demo: string) => plain(call("submit_team", { p_team: team, p_project: project, p_demo: demo || null }));
export const awardTeam = (team: string, rank: number) => plain(call("award_team", { p_team: team, p_rank: rank }));
