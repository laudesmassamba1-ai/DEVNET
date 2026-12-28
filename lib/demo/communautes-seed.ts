/** Les communautés de la démonstration : règles, étiquettes, discussions et file de l'équipe (migration 148). */
import type { DemoStore, Row } from "./store";

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

const LOOK: Record<string, Row> = {
  "c-1": { topic: "Web", approval: "nouveaux", flair_required: true, welcome: "Présente-toi en une phrase, puis montre ce que tu construis." },
  "c-2": { topic: "Algorithmique", approval: "libre", flair_required: false, welcome: "" },
  "c-3": { topic: "Cybersécurité", approval: "libre", flair_required: false, welcome: "" },
  "c-4": { topic: "Carrière", approval: "tous", flair_required: false, welcome: "" },
};
const MORE: Row[] = [
  { id: "c-5", slug: "bureau-des-eleves", name: "Bureau des élèves", description: "Les délégués préparent les soirées code et le budget.", rules: "", icon: "users", visibility: "private", created_by: "u-koffi", topic: "École", created_at: ago(30 * 24) },
  { id: "c-6", slug: "jury-hackathon", name: "Jury du hackathon", description: "Les notes et les échanges du jury de mars.", rules: "", icon: "star", visibility: "private", created_by: "u-aminata", topic: "Événement", created_at: ago(6 * 24) },
  { id: "c-7", slug: "python-debutants", name: "Python pour débuter", description: "Une question bête vaut mieux qu'une soirée perdue.", rules: "", icon: "code", visibility: "public", created_by: "u-youssef", topic: "Python", created_at: ago(50 * 24) },
];
const RULES: Record<string, [string, string][]> = {
  "c-1": [["Colle le code, pas une capture", "Une image ne se copie pas et ne se lit pas au lecteur d'écran."], ["Une question par publication", ""], ["Dis ce que tu as essayé", "Même si ça n'a pas marché."]],
  "c-2": [["On explique avant de juger", ""], ["Une piste avant la solution", "Laisse à l'autre le temps de chercher."], ["Pas d'annonces de recrutement", "Elles vont dans Carrière & Stages."]],
  "c-3": [["Rien d'illégal", "Uniquement des machines à toi ou prévues pour ça."], ["Cite tes sources", ""]],
  "c-4": [["Nomme l'employeur", "Une offre anonyme est retirée."], ["Raconte ton entretien", ""]],
  "c-7": [["Aucune question n'est trop simple", ""], ["Donne le message d'erreur en entier", ""]],
};
type Tag = [string, string, "post" | "member", string, number, boolean?];
const FLAIRS: Tag[] = [
  ["fl-1", "c-1", "post", "Question", 2], ["fl-2", "c-1", "post", "Je montre", 1], ["fl-3", "c-1", "post", "Ressource", 4], ["fl-4", "c-1", "post", "Annonce", 6, true],
  ["fl-5", "c-1", "member", "Débute", 3], ["fl-6", "c-1", "member", "Intégration", 5], ["fl-7", "c-1", "member", "Accessibilité", 4],
  ["fl-8", "c-2", "post", "Énoncé", 2], ["fl-9", "c-2", "post", "Solution", 4], ["fl-10", "c-2", "post", "Entretien", 5], ["fl-11", "c-7", "post", "Question", 2], ["fl-12", "c-7", "post", "Astuce", 4],
];
const PEOPLE: [string, string, string, string?][] = [
  ["c-5", "u-koffi", "owner"], ["c-5", "u-zainab", "member"], ["c-6", "u-aminata", "owner"], ["c-7", "u-youssef", "owner"], ["c-7", "u-chioma", "member"], ["c-7", "u-marcus", "member"],
  ["c-1", "u-youssef", "member"], ["c-1", "u-aminata", "member"],
];
const WEAR: [string, string, string][] = [["c-1", "u-zainab", "fl-7"], ["c-1", "u-marcus", "fl-6"], ["c-1", "u-chioma", "fl-5"]];

const post = (id: string, community: string, author: string, hours: number, title: string, text: string, more: Row = {}): Row => ({
  id, community_id: community, author_id: author, title, text, has_code: false, code: "", lang: "", likes: 0, comments: 0, visibility: "public", content_warning: "", created_at: ago(hours),
  state: "", state_note: "", locked: false, flair_id: null, answer_id: null, ...more,
});
const POSTS: Row[] = [
  post("pc-1", "c-1", "u-marcus", 3, "Pourquoi ma grille déborde sur téléphone ?", "Trois colonnes de 1fr, et une ligne de code trop longue pousse tout à droite.", {
    has_code: true, lang: "HTML/CSS", code: ".cartes {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n}", flair_id: "fl-1", answer_id: "cc-2",
  }),
  post("pc-2", "c-1", "u-chioma", 20, "J'ai refait la page de connexion de mon école", "L'ancienne ne passait pas au clavier. Celle-ci marche avec Tab et un lecteur d'écran. Dites-moi ce qui coince encore.", { flair_id: "fl-2" }),
  post("pc-3", "c-1", "u-zainab", 70, "Les ateliers reprennent jeudi à 18 h", "On relit vos pages ensemble en direct. Déposez un lien en commentaire avant mercredi soir.", { flair_id: "fl-4" }),
  post("pc-4", "c-1", "u-youssef", 1, "Un générateur de palettes, ça vous sert ?", "J'en ai codé un pendant le week-end. Il vérifie aussi les contrastes.", { flair_id: "fl-2", state: "attente" }),
  post("pc-5", "c-2", "u-youssef", 9, "Deux nombres dont la somme vaut k", "Tableau trié, 10⁵ éléments. J'ai une solution en n², je cherche la piste pour descendre à n.", { flair_id: "fl-8" }),
  post("pc-6", "c-2", "u-zainab", 30, "Mon entretien de ce matin", "Quarante minutes, un seul exercice sur les intervalles, et beaucoup de questions sur mes choix. Ils voulaient m'entendre réfléchir.", { flair_id: "fl-10" }),
  post("pc-7", "c-5", "u-zainab", 5, "Budget de la soirée code", "Il reste 120 euros. Pizzas ou location de la salle ?"),
  post("pc-8", "c-7", "u-chioma", 11, "Une liste comme valeur par défaut garde ses éléments", "Je croyais repartir d'une liste vide à chaque appel.", { has_code: true, lang: "Python", code: "def ajoute(x, liste=[]):\n    liste.append(x)\n    return liste", flair_id: "fl-11" }),
];
const said = (id: string, on: string, author: string, hours: number, text: string, parent: string | null = null, more: Row = {}): Row =>
  ({ id, post_id: on, author_id: author, text, parent_id: parent, gif_url: "", gif_alt: "", sticker_id: null, created_at: ago(hours), score: 0, state: "", state_note: "", pinned: false, edited_at: null, ...more });
const COMMENTS: Row[] = [
  said("cc-1", "pc-1", "u-chioma", 2.6, "J'ai eu la même chose avec un tableau. J'avais mis overflow: auto partout."),
  said("cc-2", "pc-1", "u-zainab", 2.4, "Une colonne en 1fr ne descend jamais sous la largeur de son contenu. Écris minmax(0, 1fr) et ta ligne de code défilera dans sa boîte."),
  said("cc-3", "pc-1", "u-marcus", 2.1, "C'était ça. Merci, j'ai perdu une heure là-dessus.", "cc-2"),
  said("cc-4", "pc-1", "u-zainab", 2, "Garde aussi overflow-x: auto sur le bloc de code, sinon il sera coupé.", "cc-3"),
  said("cc-5", "pc-1", "u-youssef", 1.8, "Lis la doc avant de poster."),
  said("cc-6", "pc-2", "u-koffi", 18, "Le message d'erreur est clair. Il manque juste le lien « mot de passe oublié » avant le bouton."),
  said("cc-7", "pc-5", "u-koffi", 8, "Pose un doigt à chaque bout du tableau. Si la somme est trop grande, lequel des deux dois-tu bouger ?"),
  said("cc-8", "pc-5", "u-youssef", 7.5, "Celui de droite… et comme c'est trié, je ne reviens jamais en arrière. Merci !", "cc-7"),
  said("cc-9", "pc-8", "u-youssef", 10, "La valeur par défaut est créée une seule fois, à la définition. Mets None, puis crée la liste dans la fonction."),
];
const VOTES: [string, string[], string[]?][] = [["cc-2", ["u-koffi", "u-marcus", "u-chioma"]], ["cc-1", ["u-marcus"]], ["cc-5", [], ["u-marcus", "u-chioma"]], ["cc-7", ["u-youssef", "u-zainab"]], ["cc-9", ["u-chioma", "u-marcus"]], ["cc-6", ["u-chioma"]]];
const LIKED: [string, string[]][] = [["pc-1", ["u-zainab", "u-chioma", "u-youssef"]], ["pc-2", ["u-zainab", "u-koffi", "u-marcus", "u-aminata"]], ["pc-3", ["u-marcus"]], ["pc-5", ["u-koffi", "u-zainab"]], ["pc-6", ["u-youssef"]], ["pc-8", ["u-marcus", "u-youssef"]]];

/** Range tout cela dans un store neuf. */
export function dressCommunities(store: DemoStore): DemoStore {
  for (const row of store.communities) Object.assign(row, { photo_url: "", banner_url: "", ...LOOK[String(row.id)] });
  for (const row of MORE) store.communities.push({ photo_url: "", banner_url: "", approval: "libre", flair_required: false, welcome: "", member_count: 0, ...row });
  for (const row of store.posts) Object.assign(row, { state: "", state_note: "", locked: false, flair_id: null, answer_id: null });
  for (const [id, flair] of [["p-5", "fl-2"], ["p-7", "fl-3"], ["p-8", "fl-3"]]) { const row = store.posts.find((one) => one.id === id); if (row) row.flair_id = flair; }
  for (const row of structuredClone(POSTS)) {
    const who = store.users.find((one) => one.id === row.author_id);
    store.posts.push({ ...row, author_name: who?.prenom, author_pseudo: who?.pseudo, author_color: who?.avatar_color, filiere: who?.filiere, niveau: who?.niveau });
  }
  for (const row of store.comments) Object.assign(row, { score: 0, state: "", state_note: "", pinned: false, edited_at: null });
  store.comments.push(...structuredClone(COMMENTS));
  store.comment_votes = VOTES.flatMap(([id, up, down = []]) => [...up.map((who) => ({ comment_id: id, user_id: who, vote: 1 })), ...down.map((who) => ({ comment_id: id, user_id: who, vote: -1 }))]);
  for (const vote of store.comment_votes) { const row = store.comments.find((one) => one.id === vote.comment_id); if (row) row.score = Number(row.score) + Number(vote.vote); }
  store.post_likes.push(...LIKED.flatMap(([id, who]) => who.map((user) => ({ post_id: id, user_id: user, vote: 1, created_at: ago(1) }))));
  for (const [community, user, role] of PEOPLE) store.community_members.push({ community_id: community, user_id: user, role, joined_at: ago(24 * 20) });
  for (const row of store.community_members) Object.assign(row, { flair_id: WEAR.find(([c, u]) => c === row.community_id && u === row.user_id)?.[2] ?? null, notify: false, seen_at: ago(6) });
  store.community_rules = Object.entries(RULES).flatMap(([community, rows]) => rows.map(([title, body], i) => ({ id: `ru-${community}-${i}`, community_id: community, title, body, position: i + 1 })));
  store.community_flairs = FLAIRS.map(([id, community, kind, name, tone, staff], i) => ({ id, community_id: community, kind, name, tone, staff_only: Boolean(staff), position: i }));
  store.community_pages = [
    { id: "gu-1", community_id: "c-1", title: "Demander une relecture", body: "## Avant de publier\n\n- Mets ta page en ligne, même sur une adresse provisoire.\n- Dis sur quel appareil tu l'as essayée.\n\n## Ce qu'on regarde\n\nLe clavier, les contrastes, puis la mise en page sur un petit écran.", position: 1, updated_by: "u-zainab", updated_at: ago(80) },
    { id: "gu-2", community_id: "c-1", title: "Outils utiles", body: "- `outline: 1px solid red` sur tous les blocs, pour voir ce qui déborde.\n- L'inspecteur d'accessibilité de ton navigateur.", position: 2, updated_by: "u-koffi", updated_at: ago(200) },
  ];
  store.community_bans = [];
  store.community_requests = [{ community_id: "c-5", user_id: "u-marcus", note: "Je suis délégué des M1 depuis lundi.", created_at: ago(4) }];
  store.community_invites = [{ community_id: "c-6", user_id: "u-koffi", by_id: "u-aminata", created_at: ago(3) }];
  store.community_reports = [
    { id: "cr-1", community_id: "c-1", post_id: null, comment_id: "cc-5", reporter_id: "u-marcus", rule: "Dis ce que tu as essayé", note: "Pas très accueillant.", created_at: ago(1.5), handled_at: null, handled_by: null },
    { id: "cr-2", community_id: "c-1", post_id: null, comment_id: "cc-5", reporter_id: "u-chioma", rule: "Insultes ou moquerie", note: "", created_at: ago(1.2), handled_at: null, handled_by: null },
  ];
  store.community_log = [
    { id: "cl-1", community_id: "c-1", actor_id: "u-zainab", target_id: "u-koffi", action: "role", detail: "moderator", created_at: ago(24 * 60) },
    { id: "cl-2", community_id: "c-1", actor_id: "u-koffi", target_id: "u-chioma", action: "remettre", detail: "J'ai refait la page de connexion de mon école", created_at: ago(19) },
  ];
  store.community_pinned_posts.push({ community_id: "c-1", post_id: "pc-3", pinned_by: "u-zainab", created_at: ago(69) });
  return store;
}
