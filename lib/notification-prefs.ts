/** Ce que chaque membre veut recevoir (table `notification_preferences`, migration 124). */
import { api } from "@/lib/api/client";

export type NotificationPrefs = {
  muted_kinds: string[];
  quiet_kinds: string[];
  quiet_from: number | null;
  quiet_to: number | null;
  timezone: string;
  weekly_recap: boolean;
};
export const DEFAULT_PREFS: NotificationPrefs = { muted_kinds: [], quiet_kinds: [], quiet_from: null, quiet_to: null, timezone: "Europe/Paris", weekly_recap: true };

export type Delivery = "tout" | "app" | "rien";
/** Trois niveaux pour un genre : bannière, dans l'application seulement, rien du tout. */
export function deliveryOf(prefs: NotificationPrefs, kind: string): Delivery {
  return prefs.muted_kinds.includes(kind) ? "rien" : prefs.quiet_kinds.includes(kind) ? "app" : "tout";
}
export function withDelivery(prefs: NotificationPrefs, kind: string, how: Delivery): NotificationPrefs {
  const without = (list: string[]) => list.filter((one) => one !== kind);
  return {
    ...prefs,
    muted_kinds: how === "rien" ? [...without(prefs.muted_kinds), kind] : without(prefs.muted_kinds),
    quiet_kinds: how === "app" ? [...without(prefs.quiet_kinds), kind] : without(prefs.quiet_kinds),
  };
}

export async function fetchPrefs(me: string): Promise<{ prefs: NotificationPrefs; error: boolean }> {
  const { data, error } = await api
    .from("notification_preferences")
    .select("muted_kinds, quiet_kinds, quiet_from, quiet_to, timezone, weekly_recap")
    .eq("user_id", me)
    .maybeSingle();
  return { prefs: { ...DEFAULT_PREFS, ...((data as NotificationPrefs | null) ?? {}) }, error: Boolean(error) };
}

export async function savePrefs(me: string, prefs: NotificationPrefs): Promise<boolean> {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || prefs.timezone;
  const { error } = await api
    .from("notification_preferences")
    .upsert({ user_id: me, ...prefs, timezone, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  return !error;
}
