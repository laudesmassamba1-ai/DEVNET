/** Les gestes d'un groupe de messages (migration 146). */
import { api } from "@/lib/api/client";
import { call, plainError } from "@/lib/api/call";

export type Added = { id: string; added: string[]; invited: string[] };
export type GroupPreview = {
  id: string; title: string; about: string; photo_url: string; members: number; inside: boolean; full: boolean; known: string[];
};
export const MAX_PEOPLE = 100;

type Said<T> = Promise<{ data: T | null; error: string | null }>;
async function ask<T>(name: string, args: Record<string, unknown>, fallback: string): Said<T> {
  const { data, error } = await call<T>(name, args);
  return { data, error: error && plainError(error, fallback) };
}
const done = async (name: string, args: Record<string, unknown>, fallback = "Ça n'a pas marché, réessaie") => (await ask(name, args, fallback)).error;

export const createGroup = (title: string, people: string[], photo = ""): Said<Added> =>
  ask<Added>("create_conversation_group", { p_title: title, p_people: people, p_photo: photo }, "Le groupe n'a pas pu être créé");
export const addPeople = (id: string, people: string[]): Said<Added> =>
  ask<Added>("add_to_conversation", { p_conversation: id, p_people: people }, "Personne n'a pu être ajouté");
export const removePerson = (id: string, user: string) => done("remove_from_conversation", { p_conversation: id, p_user: user });
export const setAdmin = (id: string, user: string, admin: boolean) => done("set_conversation_admin", { p_conversation: id, p_user: user, p_admin: admin });
export const saveGroup = (id: string, values: { title?: string; about?: string; photo?: string }) =>
  done("save_conversation_group", { p_conversation: id, p_title: values.title, p_about: values.about, p_photo: values.photo });
export const setRules = (id: string, values: { write?: boolean; edit?: boolean; add?: boolean }) =>
  done("set_conversation_rules", { p_conversation: id, p_write: values.write, p_edit: values.edit, p_add: values.add });
export const setDuration = (id: string, seconds: number) => done("set_conversation_duration", { p_conversation: id, p_seconds: seconds });
export const clearConversation = (id: string, hide: boolean) => done("clear_conversation", { p_conversation: id, p_hide: hide });
export const deleteForAll = (message: string) => done("delete_private_message", { p_message: message }, "Ce message n'a pas pu être supprimé");

export const inviteCode = (id: string, renew = false): Said<string> =>
  ask<string>("conversation_invite", { p_conversation: id, p_new: renew }, "Le lien n'a pas pu être créé");
export const inviteUrl = (code: string): string => `${window.location.origin}/messages/rejoindre/${code}`;
export const previewInvite = (code: string): Said<GroupPreview> => ask<GroupPreview>("conversation_preview", { p_code: code }, "Ce lien n'a pas pu être lu");
export const joinByCode = (code: string): Said<string> => ask<string>("join_conversation", { p_code: code }, "Tu n'as pas pu entrer dans ce groupe");

export async function hideMessage(me: string, message: string): Promise<string | null> {
  const { error } = await api.from("message_hidden").insert({ user_id: me, message_id: message });
  return error ? "Ce message n'a pas pu être retiré" : null;
}

export async function fetchPins(conversation: string): Promise<string[]> {
  const { data } = await api.from("conversation_pins").select("message_id, created_at").eq("conversation_id", conversation).order("created_at", { ascending: false });
  return ((data as { message_id: string }[] | null) ?? []).map((row) => row.message_id);
}
export async function setPin(conversation: string, message: string, me: string, on: boolean): Promise<string | null> {
  const { error } = on
    ? await api.from("conversation_pins").insert({ conversation_id: conversation, message_id: message, pinned_by: me })
    : await api.from("conversation_pins").delete().eq("conversation_id", conversation).eq("message_id", message);
  return error && error.code !== "23505" ? "L'épingle n'a pas pu être posée" : null;
}
