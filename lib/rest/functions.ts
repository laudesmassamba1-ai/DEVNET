/**
 * Les fonctions de la base que le navigateur peut appeler.
 *
 * Une liste fermée : la passerelle n'exécute que ces noms, avec ces arguments
 * typés. Chacune vérifie elle-même qui l'appelle ; en ajouter une ici ne donne
 * aucun droit de plus que ceux posés par sa migration.
 */
type ArgType = "uuid" | "uuid[]" | "text" | "boolean" | "integer" | "timestamptz" | "jsonb";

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
  // Messages privés et groupes (migration 146).
  private_inbox: {},
  conversation_reads: { p_conversation: "text" },
  people_seen: { p_people: "uuid[]" },
  set_privacy_settings: {
    p_read_receipts: "boolean", p_show_typing: "boolean", p_show_seen: "text", p_who_can_add: "text", p_who_can_call: "text", p_default_ttl: "integer",
  },
  create_conversation_group: { p_title: "text", p_people: "uuid[]", p_photo: "text" },
  add_to_conversation: { p_conversation: "text", p_people: "uuid[]" },
  remove_from_conversation: { p_conversation: "text", p_user: "uuid" },
  set_conversation_admin: { p_conversation: "text", p_user: "uuid", p_admin: "boolean" },
  save_conversation_group: { p_conversation: "text", p_title: "text", p_about: "text", p_photo: "text" },
  set_conversation_rules: { p_conversation: "text", p_write: "boolean", p_edit: "boolean", p_add: "boolean" },
  set_conversation_duration: { p_conversation: "text", p_seconds: "integer" },
  conversation_invite: { p_conversation: "text", p_new: "boolean" },
  conversation_preview: { p_code: "text" },
  join_conversation: { p_code: "text" },
  delete_private_message: { p_message: "uuid" },
  clear_conversation: { p_conversation: "text", p_hide: "boolean" },
  vote_message: { p_type: "text", p_message: "uuid", p_choice: "integer", p_on: "boolean" },
  close_message_poll: { p_type: "text", p_message: "uuid" },
  // Salons (migration 147).
  my_groups: {},
  join_public_group: { p_group: "uuid" },
  group_board: { p_group: "uuid" },
  read_channel: { p_channel: "uuid" },
  unread_channel: { p_channel: "uuid", p_message: "uuid" },
  read_group: { p_group: "uuid" },
  channel_reads: { p_channel: "uuid" },
  set_group_notify: { p_group: "uuid", p_level: "text", p_until: "timestamptz" },
  set_channel_notify: { p_channel: "uuid", p_level: "text", p_until: "timestamptz" },
  create_group: { p_name: "text", p_about: "text", p_category: "text", p_visibility: "text", p_model: "text", p_photo: "text" },
  save_channel_access: { p_channel: "uuid", p_private: "boolean", p_roles: "uuid[]", p_people: "uuid[]" },
  arrange_channels: { p_group: "uuid", p_order: "jsonb" },
  set_group_nickname: { p_group: "uuid", p_user: "uuid", p_name: "text" },
  silence_group_member: { p_group: "uuid", p_user: "uuid", p_minutes: "integer" },
  give_group: { p_group: "uuid", p_user: "uuid" },
  set_group_rules: { p_group: "uuid", p_rules: "text" },
  create_channel_webhook: { p_channel: "uuid", p_name: "text" },
  // 148 : communautés
  create_community: { p_name: "text", p_about: "text", p_topic: "text", p_visibility: "text", p_model: "text", p_photo: "text" },
  community_card: { p_slug: "text" },
  my_communities: {},
  see_community: { p_community: "uuid" },
  community_feed: { p_community: "uuid", p_sort: "text", p_days: "integer", p_flair: "uuid", p_words: "text", p_offset: "integer", p_limit: "integer" },
  request_community: { p_community: "uuid", p_note: "text" },
  answer_community_request: { p_community: "uuid", p_user: "uuid", p_accept: "boolean" },
  invite_to_community: { p_community: "uuid", p_user: "uuid" },
  ban_community_member: { p_community: "uuid", p_user: "uuid", p_reason: "text", p_days: "integer" },
  unban_community_member: { p_community: "uuid", p_user: "uuid" },
  give_community: { p_community: "uuid", p_user: "uuid" },
  moderate_community: { p_type: "text", p_id: "uuid", p_action: "text", p_reason: "text" },
  keep_answer: { p_post: "uuid", p_comment: "uuid" },
  report_to_community: { p_type: "text", p_id: "uuid", p_rule: "text", p_note: "text" },
  community_queue: { p_community: "uuid" },
  community_stats: { p_community: "uuid" },
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** La valeur est-elle du bon type ? `null` et l'absence valent « non précisé ». */
export function fitsType(value: unknown, type: ArgType): boolean {
  if (value === null || value === undefined) return true;
  if (type === "uuid") return typeof value === "string" && UUID.test(value);
  if (type === "uuid[]") return Array.isArray(value) && value.length <= 200 && value.every((one) => typeof one === "string" && UUID.test(one));
  if (type === "boolean") return typeof value === "boolean";
  if (type === "integer") return Number.isInteger(value) && Math.abs(value as number) < 2 ** 31;
  if (type === "jsonb") return typeof value === "object" && JSON.stringify(value).length <= 40_000;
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
    values: given.map(([key, type]) => (type === "jsonb" ? JSON.stringify(args[key]) : args[key])),
  };
}
