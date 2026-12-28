/** Un groupe de messages déjà vivant, pour la démonstration. */
import type { Row } from "./store";

const MIN = 60_000;
const HOUR = 60 * MIN;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
export const DEMO_GROUP_ID = "groupe-coop";

const says = (id: string, author: string, name: string, text: string, at: number, more: Row = {}): Row =>
  ({ id, conversation_id: DEMO_GROUP_ID, author_id: author, author_name: name, text, created_at: ago(at), ...more });

export const demoGroups = (): Row[] => [{
  id: DEMO_GROUP_ID, kind: "groupe", title: "Coopérative d'Abidjan", about: "Le suivi des récoltes, de la saisie au tableau de bord.", photo_url: "",
  participants: ["u-aminata", "u-koffi", "u-thabo", "u-youssef", "u-zainab"], admins: ["u-koffi"], created_by: "u-koffi", created_at: ago(50 * HOUR),
  only_admins_write: false, only_admins_edit: false, only_admins_add: false, ttl_s: 0, invite_code: "democoop2026abidjan00",
  last_message: "@koffi tu peux relire l'export avant ce soir ?", last_message_at: ago(12 * MIN), last_author: "u-zainab", last_event: "", last_id: "pg-8",
}];

export const demoGroupMessages = (): Row[] => [
  says("pg-1", "u-koffi", "Koffi", "", 50 * HOUR, { event: "cree", event_targets: [], event_note: "Coopérative d'Abidjan" }),
  says("pg-2", "u-koffi", "Koffi", "", 50 * HOUR - MIN, { event: "ajoute", event_targets: ["u-aminata", "u-thabo", "u-youssef", "u-zainab"], event_note: "" }),
  says("pg-3", "u-aminata", "Aminata", "J'ai nettoyé les 600 lignes de récoltes. Il reste 14 dates impossibles, je les ai mises à part.", 26 * HOUR),
  says("pg-4", "u-aminata", "Aminata", "Certaines sont en février 2031.", 26 * HOUR - MIN),
  says("pg-5", "u-thabo", "Thabo", "Je peux ajouter une vérification à la saisie, ça évitera de les corriger à la main.", 25 * HOUR, { reply_to_id: "pg-3" }),
  says("pg-6", "u-youssef", "Youssef", "On fait le point quand ?\nJeudi 18 h\nVendredi 12 h\nSamedi 10 h", 3 * HOUR, { poll: "plusieurs" }),
  says("pg-7", "u-koffi", "Koffi", "Je mets le dépôt à jour dans la soirée.", 40 * MIN),
  says("pg-8", "u-zainab", "Zainab", "@koffi tu peux relire l'export avant ce soir ?", 12 * MIN, { mentions: ["u-koffi"] }),
];

export const demoVotes = (): Row[] => [
  ["u-youssef", 0], ["u-aminata", 0], ["u-thabo", 1], ["u-zainab", 0], ["u-aminata", 2],
].map(([user_id, choice]) => ({ target_type: "direct_message", target_id: "pg-6", user_id, choice }));

/** Jusqu'où chacun a déjà lu ; sans ligne, rien n'est lu. */
export const demoReads = (): Row[] => [
  { conversation_id: DEMO_GROUP_ID, user_id: "u-koffi", last_read_at: ago(38 * MIN) },
  { conversation_id: DEMO_GROUP_ID, user_id: "u-aminata", last_read_at: ago(9 * MIN) },
  { conversation_id: DEMO_GROUP_ID, user_id: "u-zainab", last_read_at: ago(12 * MIN) },
  { conversation_id: DEMO_GROUP_ID, user_id: "u-thabo", last_read_at: ago(2 * HOUR) },
  { conversation_id: "conv-aminata-koffi", user_id: "u-aminata", last_read_at: ago(20 * MIN) },
];
