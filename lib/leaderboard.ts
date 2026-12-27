/** Le classement complet (migration 126) : période, cercle, langage, ville. */
import { call } from "@/lib/api/call";
import type { UserLite } from "@/lib/types";

export type RankRow = { rank: number; points: number; me: boolean; user: UserLite & { ville?: string; langages?: string[]; is_admin?: boolean } };
export type Ranking = { total: number; rows: RankRow[] };
export const PERIODS = [{ days: 7, label: "7 jours" }, { days: 30, label: "30 jours" }, { days: 0, label: "Depuis le début" }] as const;

export const fetchRanking = (by: { days: number; lang?: string; city?: string; circle?: boolean }) =>
  call<Ranking>("leaderboard", { p_days: by.days, p_lang: by.lang || null, p_city: by.city || null, p_circle: Boolean(by.circle) });
