/** Rôles créés par un salon et mode lent des canaux (migrations 134 et 147). */
import { api } from "@/lib/api/client";

export const RIGHTS = [
  { id: "epingler", label: "Épingler pour tous" },
  { id: "effacer", label: "Effacer un message, fermer un fil" },
  { id: "canaux", label: "Créer et régler les canaux" },
  { id: "annoncer", label: "Écrire dans les annonces, citer tout le monde" },
  { id: "inviter", label: "Inviter et accepter" },
  { id: "exclure", label: "Couper la parole, exclure" },
  { id: "regles", label: "Modifier les règles du salon" },
  { id: "emojis", label: "Ajouter des emojis" },
] as const;
export type Right = (typeof RIGHTS)[number]["id"];
/** `color` : 0 sans couleur, sinon une des six teintes. `shown` : à part dans la liste des membres. */
export type CustomRole = { id: string; name: string; rights: Right[]; color?: number; position?: number; shown?: boolean };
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
  const assigned = roles.find((one) => one.id === roleId)?.rights ?? [];
  if (staff) {
    // L'équipe garde les pouvoirs de modération, mais l'édition des règles
    // reste une délégation explicite du créateur, même pour un modérateur.
    return new Set([
      ...RIGHTS.filter((one) => one.id !== "regles").map((one) => one.id),
      ...(assigned.includes("regles") ? ["regles" as const] : []),
    ]);
  }
  return new Set(assigned);
}

export async function fetchRoles(group: string): Promise<CustomRole[]> {
  const { data } = await api.from("group_roles").select("id, name, rights, color, position, shown, created_at").eq("group_id", group).order("created_at", { ascending: true });
  return ((data as CustomRole[] | null) ?? []).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
}
export async function saveRole(group: string, role: Omit<CustomRole, "id"> & { id?: string }): Promise<string | null> {
  const values = { name: role.name.trim(), rights: role.rights, color: role.color ?? 0, position: role.position ?? 0, shown: role.shown ?? false };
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
