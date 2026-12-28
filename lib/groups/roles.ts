/** Rôles créés par un salon et mode lent des canaux (migration 134). */
import { api, usingDemoData } from "@/lib/api/client";

export const RIGHTS = [
  { id: "epingler", label: "Épingler pour tous" },
  { id: "effacer", label: "Effacer un message" },
  { id: "canaux", label: "Régler les canaux" },
  { id: "inviter", label: "Inviter et accepter" },
  { id: "exclure", label: "Exclure un membre" },
] as const;
export type Right = (typeof RIGHTS)[number]["id"];
export type CustomRole = { id: string; name: string; rights: Right[] };
export const ROLES_MAX = 10;

/** Les attentes proposées, en secondes ; la base refuse les autres. */
export const SLOW_CHOICES = [0, 5, 15, 30, 60, 300, 900, 3600] as const;
/** « 30 s », « 5 min », « 1 h ». */
export function waitText(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) {
    const rest = seconds % 60;
    return rest ? `${Math.floor(seconds / 60)} min ${rest} s` : `${seconds / 60} min`;
  }
  return `${Math.floor(seconds / 3600)} h`;
}
/** Le refus de la base (« mode lent : encore 12 s ») redevient un nombre. */
export function slowLeft(message: string | undefined): number | null {
  const found = /mode lent : encore (\d+) s/.exec(message ?? "");
  return found ? Number(found[1]) : null;
}

/** Ce que quelqu'un peut faire : l'équipe peut tout, les autres selon leur rôle. */
export function rightsOf(staff: boolean, roleId: string | null | undefined, roles: CustomRole[]): Set<Right> {
  if (staff) return new Set(RIGHTS.map((one) => one.id));
  return new Set(roles.find((one) => one.id === roleId)?.rights ?? []);
}

export async function fetchRoles(group: string): Promise<CustomRole[]> {
  if (usingDemoData()) return [];
  const { data } = await api.from("group_roles").select("id, name, rights").eq("group_id", group).order("created_at", { ascending: true });
  return (data as CustomRole[] | null) ?? [];
}
export async function saveRole(group: string, role: { id?: string; name: string; rights: Right[] }): Promise<string | null> {
  const values = { name: role.name.trim(), rights: role.rights };
  const { error } = role.id
    ? await api.from("group_roles").update(values).eq("id", role.id)
    : await api.from("group_roles").insert({ group_id: group, ...values });
  if (!error) return null;
  return error.code === "23505" ? "Ce nom est déjà pris." : "Rôle non gardé, réessaie.";
}
export async function dropRole(id: string): Promise<string | null> {
  const { error } = await api.from("group_roles").delete().eq("id", id);
  return error ? "Rôle non supprimé, réessaie." : null;
}
export async function saveChannel(id: string, values: { name: string; topic: string; slow_s: number }): Promise<string | null> {
  const { data, error } = await api.from("channels").update(values).eq("id", id).select("id");
  if (error || (Array.isArray(data) && data.length === 0)) return "Canal non modifié, réessaie.";
  return null;
}
