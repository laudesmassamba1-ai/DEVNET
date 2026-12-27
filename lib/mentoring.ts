/** Mentorat (migration 129) : proposer son aide, la demander, suivre. */
import { api, usingDemoData } from "@/lib/api/client";
import { call } from "@/lib/api/call";
import { AUTHOR_COLUMNS } from "@/lib/post-projections";
import type { UserLite } from "@/lib/types";

export type Mentor = { user_id: string; topics: string[]; about: string; seats: number; open: boolean; person: UserLite | null };
export type MentorRequest = {
  id: string; mentor_id: string; mentee_id: string; goal: string; state: "attente" | "acceptee" | "refusee" | "terminee"; created_at: string;
  mentor: UserLite | null; mentee: UserLite | null;
};
export const REQUEST_STATES = { attente: "En attente", acceptee: "En cours", refusee: "Refusée", terminee: "Terminée" } as const;
export const MORE_TOPICS = ["Trouver un stage", "Relire du code", "Préparer un entretien", "Algorithmique", "Bases de données", "Mettre en ligne", "Sécurité", "Design"];

export async function fetchMentoring(me: string): Promise<{ mentors: Mentor[]; requests: MentorRequest[]; error: string | null }> {
  if (usingDemoData()) return { mentors: [], requests: [], error: null };
  const [mentors, requests] = await Promise.all([
    api.from("mentors").select(`*, person:users(${AUTHOR_COLUMNS})`).order("updated_at", { ascending: false }).limit(100),
    api.from("mentor_requests").select(`*, mentor:users!mentor_requests_mentor_id_fkey(${AUTHOR_COLUMNS}), mentee:users!mentor_requests_mentee_id_fkey(${AUTHOR_COLUMNS})`)
      .or(`mentor_id.eq.${me},mentee_id.eq.${me}`).order("created_at", { ascending: false }).limit(100),
  ]);
  return { mentors: (mentors.data as Mentor[] | null) ?? [], requests: (requests.data as MentorRequest[] | null) ?? [], error: mentors.error?.message ?? requests.error?.message ?? null };
}
export async function saveMentor(me: string, exists: boolean, values: Pick<Mentor, "topics" | "about" | "seats" | "open">): Promise<string | null> {
  const row = { ...values, about: values.about.trim(), updated_at: new Date().toISOString() };
  const { error } = exists ? await api.from("mentors").update(row).eq("user_id", me) : await api.from("mentors").insert({ ...row, user_id: me });
  return error?.message ?? null;
}
export async function stopMentoring(me: string): Promise<string | null> {
  const { error } = await api.from("mentors").delete().eq("user_id", me);
  return error?.message ?? null;
}
export async function askMentor(mentor: string, me: string, goal: string): Promise<string | null> {
  const { error } = await api.from("mentor_requests").insert({ mentor_id: mentor, mentee_id: me, goal: goal.trim() });
  return error ? (/duplicate|23505/i.test(error.message) ? "tu as déjà une demande avec cette personne" : error.message) : null;
}
export async function dropMentorRequest(id: string): Promise<string | null> {
  const { error } = await api.from("mentor_requests").delete().eq("id", id);
  return error?.message ?? null;
}
export const answerMentor = (id: string, state: "acceptee" | "refusee" | "terminee") => call("answer_mentor_request", { p_request: id, p_state: state }).then((res) => res.error);
