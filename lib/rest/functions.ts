/**
 * Les fonctions de la base que le navigateur peut appeler.
 *
 * Une liste fermée : la passerelle n'exécute que ces noms, avec ces arguments
 * typés. Chacune vérifie elle-même qui l'appelle ; en ajouter une ici ne donne
 * aucun droit de plus que ceux posés par sa migration.
 */
type ArgType = "uuid" | "uuid[]" | "text" | "boolean" | "integer" | "timestamptz";

export const REST_FUNCTIONS: Record<string, Record<string, ArgType>> = {
  poll_results: { p_posts: "uuid[]" },
  vote_poll: { p_poll: "uuid", p_option: "uuid" },
  answer_follow_request: { p_follower: "uuid", p_accept: "boolean" },
  leaderboard: { p_days: "integer", p_lang: "text", p_city: "text", p_circle: "boolean" },
  week_recap: {},
  quiet_places: {},
  mute_group: { p_group: "uuid", p_until: "timestamptz" },
  request_group: { p_group: "uuid", p_note: "text" },
  answer_group_request: { p_group: "uuid", p_user: "uuid", p_accept: "boolean" },
  group_invite_preview: { p_code: "text" },
  join_group_by_code: { p_code: "text" },
  invite_to_group: { p_group: "uuid", p_user: "uuid" },
  ban_group_member: { p_group: "uuid", p_user: "uuid", p_reason: "text" },
  unban_group_member: { p_group: "uuid", p_user: "uuid" },
  group_stats: { p_group: "uuid" },
  search_code: { p_query: "text", p_project: "uuid", p_limit: "integer" },
  answer_application: { p_offer: "uuid", p_user: "uuid", p_keep: "boolean" },
  join_team: { p_team: "uuid" },
  submit_team: { p_team: "uuid", p_project: "uuid", p_demo: "text" },
  award_team: { p_team: "uuid", p_rank: "integer" },
  answer_mentor_request: { p_request: "uuid", p_state: "text" },
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** La valeur est-elle du bon type ? `null` et l'absence valent « non précisé ». */
export function fitsType(value: unknown, type: ArgType): boolean {
  if (value === null || value === undefined) return true;
  if (type === "uuid") return typeof value === "string" && UUID.test(value);
  if (type === "uuid[]") return Array.isArray(value) && value.length <= 200 && value.every((one) => typeof one === "string" && UUID.test(one));
  if (type === "boolean") return typeof value === "boolean";
  if (type === "integer") return Number.isInteger(value) && Math.abs(value as number) < 2 ** 31;
  if (type === "timestamptz") return typeof value === "string" && Number.isFinite(Date.parse(value));
  return typeof value === "string" && value.length <= 4000;
}

/** La requête prête à partir, ou `null` si un argument ne convient pas. */
export function functionCall(name: string, args: Record<string, unknown>): { sql: string; values: unknown[] } | null {
  const spec = Object.hasOwn(REST_FUNCTIONS, name) ? REST_FUNCTIONS[name] : null;
  if (!spec) return null;
  const given = Object.entries(spec).filter(([key]) => args[key] !== undefined && args[key] !== null);
  if (!given.every(([key, type]) => fitsType(args[key], type))) return null;
  return {
    sql: `select public.${name}(${given.map(([key, type], i) => `${key} => $${i + 1}::${type}`).join(", ")}) as value`,
    values: given.map(([key]) => args[key]),
  };
}
