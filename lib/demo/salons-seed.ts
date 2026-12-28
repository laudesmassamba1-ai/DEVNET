/** Un salon déjà vivant, pour la démonstration (migration 147). */
import type { Row } from "./store";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const PEOPLE: Record<string, [string, string]> = {
  "u-koffi": ["Koffi", "av-lime"], "u-aminata": ["Aminata", "av-pink"], "u-thabo": ["Thabo", "av-sage"], "u-zainab": ["Zainab", "av-sage"], "u-chioma": ["Chioma", "av-orange"],
};
const says = (id: string, channel: string, author: string, text: string, at: number, more: Row = {}): Row =>
  ({ id, group_id: "g-1", channel_id: channel, author_id: author, author_name: PEOPLE[author][0], author_color: PEOPLE[author][1], text, is_code: false, event: "", mentions: [], created_at: ago(at), ...more });

/** Un petit dessin à plat, pour les emojis maison. */
const drawn = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${body}</svg>`)}`;

export const SALON_SEED: Record<string, () => Row[]> = {
  channel_categories: () => [
    { id: "cat-1", group_id: "g-1", name: "Accueil", position: 0 },
    { id: "cat-2", group_id: "g-1", name: "Travail", position: 1 },
    { id: "cat-3", group_id: "g-1", name: "Vocal", position: 2 },
  ],
  channel_access: () => [],
  group_roles: () => [
    { id: "gr-1", group_id: "g-1", name: "Relecteurs", rights: ["epingler", "effacer"], color: 2, position: 0, shown: true, created_at: ago(40 * DAY) },
    { id: "gr-2", group_id: "g-1", name: "Mentors", rights: ["annoncer", "inviter"], color: 4, position: 1, shown: true, created_at: ago(39 * DAY) },
  ],
  group_threads: () => [
    { id: "sm-6", group_id: "g-1", channel_id: "ch-2", title: "Lecture des CSV mal encodés", created_by: "u-thabo", created_at: ago(5 * HOUR), last_at: ago(3 * HOUR), replies: 2, closed: false, pinned: false },
    { id: "sf-1", group_id: "g-1", channel_id: "ch-7", title: "Pourquoi mon dictionnaire perd des clés ?", created_by: "u-zainab", created_at: ago(9 * HOUR), last_at: ago(50 * MIN), replies: 2, closed: false, pinned: false },
    { id: "sf-2", group_id: "g-1", channel_id: "ch-7", title: "Bien poser une question ici", created_by: "u-aminata", created_at: ago(30 * DAY), last_at: ago(30 * DAY), replies: 0, closed: false, pinned: true },
    { id: "sf-3", group_id: "g-1", channel_id: "ch-7", title: "pip install échoue derrière un proxy", created_by: "u-chioma", created_at: ago(2 * DAY), last_at: ago(28 * HOUR), replies: 1, closed: true, pinned: false },
  ],
  group_webhooks: () => [{ id: "wh-1", group_id: "g-1", channel_id: "ch-2", name: "Intégration", created_by: "u-koffi", created_at: ago(12 * DAY), last_used_at: ago(2 * HOUR) }],
  group_emojis: () => [
    { id: "00000000-0000-4000-8000-0000000000e1", group_id: "g-1", name: "serpent", url: drawn('<path d="M10 34c0-8 10-6 14-10s-2-9-8-7" fill="none" stroke="#2f7d4f" stroke-width="7" stroke-linecap="round"/><path d="M10 34c4 6 18 6 24 0s4-14-2-16" fill="none" stroke="#2f7d4f" stroke-width="7" stroke-linecap="round"/><circle cx="17" cy="16" r="1.8" fill="#fff"/>'), created_by: "u-koffi", created_at: ago(20 * DAY) },
    { id: "00000000-0000-4000-8000-0000000000e2", group_id: "g-1", name: "vert", url: drawn('<rect x="6" y="6" width="36" height="36" rx="10" fill="#2f7d4f"/><path d="M15 25l7 7 12-15" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'), created_by: "u-koffi", created_at: ago(20 * DAY) },
  ],
  group_join_requests: () => [{ group_id: "g-2", user_id: "u-thabo", note: "J'aimerais aider sur les exercices de graphes.", created_at: ago(7 * HOUR) }],
  group_invites: () => [{ id: "gi-1", group_id: "g-2", created_by: "u-koffi", code: "demoalgo2026", uses: 2, max_uses: null, expires_at: null, created_at: ago(3 * DAY) }],
  group_bans: () => [],
  group_log: () => [
    { id: "gl-1", group_id: "g-1", actor_id: "u-aminata", target_id: "u-thabo", action: "role", detail: "", created_at: ago(39 * DAY) },
    { id: "gl-2", group_id: "g-1", actor_id: "u-koffi", target_id: null, action: "robot", detail: "Intégration", created_at: ago(12 * DAY) },
    { id: "gl-3", group_id: "g-1", actor_id: "u-koffi", target_id: null, action: "canal_cree", detail: "questions", created_at: ago(30 * DAY) },
  ],
};

export const salonChannels = (): Row[] => [
  { id: "ch-6", slug: "annonces", name: "annonces", topic: "Dates des ateliers et nouvelles du salon.", kind: "annonces", category_id: "cat-1", position: 3 },
  { id: "ch-7", slug: "questions", name: "questions", topic: "Un sujet par question. Donne le code et le message d'erreur.", kind: "forum", category_id: "cat-2", position: 4 },
  { id: "ch-8", slug: "salle-d-etude", name: "salle d'étude", topic: "", kind: "vocal", category_id: "cat-3", position: 5 },
  { id: "ch-9", slug: "equipe", name: "équipe", topic: "Ce que l'équipe prépare.", kind: "texte", category_id: "cat-2", position: 6, is_private: true, allowed_roles: ["gr-1"] },
].map((one) => ({ group_id: "g-1", is_private: false, allowed_roles: [], slow_s: 0, created_by: "u-aminata", created_at: ago(30 * DAY), ...one }));

export const salonMessages = (): Row[] => [
  says("sm-1", "ch-1", "u-chioma", "", 2 * DAY, { event: "rejoint" }),
  says("sm-2", "ch-1", "u-chioma", "Bonjour tout le monde. Je suis à Lagos, je passe de Java à Python pour un stage en données.", 2 * DAY - 4 * MIN),
  says("sm-3", "ch-1", "u-aminata", "Bienvenue ! Commence par #aide si quelque chose bloque, on répond vite le soir.", 2 * DAY - 9 * MIN),
  says("sm-4", "ch-1", "u-thabo", "L'atelier pandas, quel jour vous arrange ?\nMercredi 19 h\nSamedi 10 h\nDimanche 16 h", 26 * HOUR, { poll: "plusieurs" }),
  says("sm-5", "ch-2", "u-aminata", "J'ai relu la branche du registre. Deux remarques sur la gestion des dates, le reste est bon.", 6 * HOUR),
  says("sm-6", "ch-2", "u-thabo", "Les fichiers de Bouaké sont en latin-1, pas en utf-8. Je cherche une façon propre de le détecter.", 5 * HOUR),
  says("sm-7", "ch-2", "u-aminata", "Essaie utf-8 d'abord et retombe sur latin-1 si ça casse. charset-normalizer sinon.", 4 * HOUR, { thread_id: "sm-6" }),
  says("sm-8", "ch-2", "u-thabo", "with open(path, encoding=\"utf-8\") as f:\n    try:\n        return f.read()\n    except UnicodeDecodeError:\n        return path.read_text(\"latin-1\")", 3 * HOUR, { thread_id: "sm-6", is_code: true }),
  says("sm-9", "ch-2", "u-koffi", "Construction 214 réussie en 1 min 12 s. Tous les tests passent.", 2 * HOUR, { author_name: "Intégration", webhook_id: "wh-1" }),
  says("sm-10", "ch-1", "u-aminata", "Samedi, alors. Je prépare un jeu de données sur les prix du cacao.", 70 * MIN),
  says("sm-11", "ch-1", "u-aminata", "Prenez pandas 3 si vous pouvez, la lecture des dates a changé.", 69 * MIN),
  says("sm-12", "ch-1", "u-zainab", "@koffi tu nous montres ton nettoyage des coopératives samedi ?", 14 * MIN, { mentions: ["u-koffi"] }),
  says("sm-13", "ch-6", "u-aminata", "**Atelier pandas samedi à 10 h**, dans la salle d'étude. Venez avec un fichier CSV à vous.", 60 * MIN),
  says("sm-14", "ch-9", "u-aminata", "Il nous faut une personne de plus pour relire les questions du forum.", 8 * HOUR),
  says("sf-1", "ch-7", "u-zainab", "Je remplis un dictionnaire dans une boucle et il me manque des entrées à la fin. Il y a 40 lignes dans le fichier, 31 clés dans le résultat.", 9 * HOUR),
  says("sf-1a", "ch-7", "u-thabo", "Tu as sûrement des noms en double. La dernière valeur écrase la précédente.", 8 * HOUR, { thread_id: "sf-1" }),
  says("sf-1b", "ch-7", "u-zainab", "C'était ça, neuf doublons. Je passe à une liste par clé.", 50 * MIN, { thread_id: "sf-1" }),
  says("sf-2", "ch-7", "u-aminata", "Écris ce que tu voulais obtenir, ce que tu obtiens, et colle le code en bloc. Une question par sujet.", 30 * DAY),
  says("sf-3", "ch-7", "u-chioma", "pip s'arrête sur « connection timed out » au bureau. À la maison tout marche.", 2 * DAY),
  says("sf-3a", "ch-7", "u-aminata", "pip install --proxy http://hôte:port. Demande l'adresse à ton service informatique.", 28 * HOUR, { thread_id: "sf-3" }),
];

export const salonVotes = (): Row[] => ([["u-aminata", 1], ["u-zainab", 1], ["u-chioma", 1], ["u-chioma", 0], ["u-thabo", 2]] as const)
  .map(([user_id, choice]) => ({ target_type: "group_message", target_id: "sm-4", user_id, choice }));

/** Ce que Koffi a déjà lu : l'accueil jusqu'à hier, le reste d'hier aussi. */
export const salonReads = (): Row[] => [["ch-1", 80 * MIN], ["ch-2", 5.5 * HOUR], ["ch-3", MIN], ["ch-6", 3 * HOUR], ["ch-7", HOUR], ["ch-9", HOUR]]
  .map(([channel_id, at]) => ({ channel_id, user_id: "u-koffi", role: "member", last_read_at: ago(at as number), joined_at: ago(50 * DAY) }));

/** Pose l'allure, les rôles et les catégories sur les lignes d'origine. */
export function dressSalons(tables: { groups: Row[]; channels: Row[]; group_members: Row[] }): void {
  const first = tables.groups.find((one) => one.id === "g-1");
  if (first) Object.assign(first, { welcome_channel: "ch-1", default_notify: "mentions", rules: "1. On explique, on ne se moque pas.\n2. Le code en bloc, jamais en capture.\n3. Une question par sujet dans le forum." });
  const second = tables.groups.find((one) => one.id === "g-2");
  if (second) second.visibility = "demande";
  for (const [id, category_id] of [["ch-1", "cat-1"], ["ch-2", "cat-2"], ["ch-3", "cat-2"]]) {
    const channel = tables.channels.find((one) => one.id === id);
    if (channel) channel.category_id = category_id;
  }
  for (const [user, role_id] of [["u-chioma", "gr-1"], ["u-zainab", "gr-2"]]) {
    const member = tables.group_members.find((one) => one.group_id === "g-1" && one.user_id === user);
    if (member) member.role_id = role_id;
  }
}
