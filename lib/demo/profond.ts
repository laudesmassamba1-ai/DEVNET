import type {
  Bookmark, Comment, EventRow, Live, LiveMessage, LiveReaction, MessagePin, MessageReaction, Story,
} from "@/lib/types";
import { DEMO_POSTS, DEMO_USERS } from "./data";
import { DEMO_COMMENTS } from "./social";

/**
 * Signets, discussions, messagerie, stories — le jeu de démonstration.
 *
 * Trois règles valent ici comme partout ailleurs dans `lib/demo/` :
 *
 * - une donnée **dérivée** ne s'écrit pas à la main (les compteurs
 *   viennent des tables de jonction) ;
 * - une donnée dont l'absence serait **falsifiable** ne se fabrique pas
 *   (on ne prétend pas que quelqu'un a vu un message qu'il n'a pas pu
 *   voir) ;
 * - une ligne qui n'aurait pas de sens en base est refusée ici aussi
 *   (clé étrangère, unicité, expiration).
 */

const t0 = Date.parse("2026-10-03T14:00:00Z");
const MIN = 60_000;
const HOUR = 3_600_000;

const ago = (ms: number): string => new Date(t0 - ms).toISOString();

const USER_IDS = new Set(DEMO_USERS.map((u) => u.id));

/**
 * Les identifiants des commentaires existants, par publication.
 *
 * Sert à **vérifier** qu'un parent désigné vit bien sur la même
 * publication que sa réponse. La constitution précédente choisissait le
 * parent par auteur dans une table globale — et le troisième rattachement
 * pointait vers un commentaire d'une **autre** publication : en base, la
 * clé étrangère l'aurait accepté (elle ne contraint pas le post), mais le
 * fil affichait une réponse sous un commentaire qu'elle ne répondait
 * pas. Le genre de ligne qui a l'air normale et qui ment.
 */
const COMMENT_IDS_BY_POST = new Map<string, Set<string>>();
for (const c of DEMO_COMMENTS) {
  const set = COMMENT_IDS_BY_POST.get(c.post_id) ?? new Set<string>();
  set.add(c.id);
  COMMENT_IDS_BY_POST.set(c.post_id, set);
}

/** Vrai si `parentId` peut recevoir une réponse sur `postId`. */
function parentFits(parentId: string, postId: string): boolean {
  return COMMENT_IDS_BY_POST.get(postId)?.has(parentId) ?? false;
}

/**
 * Les signets.
 *
 * Volontairement **sparse** : quatre signets, pas la moitié du fil. Un
 * jeu de démonstration où tout le monde a tout enregistré ne montre
 * rien — une liste de lecture n'a d'intérêt que si elle est courte, et
 * qu'on voit clairement ce qu'on a choisi de garder.
 *
 * On ne garde que des identifiants d'auteurs réels : un signet vers un
 * compte inexistant est une ligne que Postgres refuserait.
 */
export const DEMO_BOOKMARKS: Bookmark[] = [
  { post_id: "p-11", user_id: "u-koffi", created_at: ago(6 * HOUR) },
  { post_id: "p-16", user_id: "u-koffi", created_at: ago(2 * HOUR) },
  { post_id: "p-3", user_id: "u-koffi", created_at: ago(28 * MIN) },
  { post_id: "p-18", user_id: "u-aminata", created_at: ago(9 * HOUR) },
]
  .filter((b) => USER_IDS.has(b.user_id))
  .filter((b) => DEMO_POSTS.some((p) => p.id === b.post_id));

/**
 * Les réponses en fil.
 *
 * Quatre réponses, `parent_id` nommé **explicitement** et vérifié : le
 * parent doit exister et vivre sur la même publication. On ne déduit pas
 * « le premier commentaire de ce post », parce que le rattachement d'une
 * réponse change alors de cible dès qu'on insère un commentaire au-dessus
 * — un test qui bouge tout seul.
 *
 * La quatrième répond à `cr-1`, une **réponse**. Le client n'en produit
 * jamais (il remonte à la racine, voir `lib/social.ts`), mais la base
 * l'autorise : elle ne refuse qu'un parent qui serait la ligne elle-même.
 * Le cas est présent exprès — c'est lui qui prouve que l'interface sait
 * remonter à la racine au lieu d'afficher une réponse orpheline.
 */
const RAW_REPLIES: {
  post_id: string;
  author_id: string;
  parent_id: string;
  text: string;
  after: number;
}[] = [
  { post_id: "p-1", author_id: "u-youssef", parent_id: "c-1",
    text: "Le `;` en trop, c'est ma spécialité. J'ai perdu un week-end là-dessus une fois.",
    after: 30 },
  { post_id: "p-1", author_id: "u-chioma", parent_id: "c-2",
    text: "Les messages d'erreur qui ne disent rien, c'est la moitié du métier. Le reste, c'est de savoir quoi écrire.",
    after: 42 },
  { post_id: "p-11", author_id: "u-zainab", parent_id: "c-17",
    text: "J'ai exactement ce fichier de 200 Mo chez moi. Merci d'avoir laissé le code, ça m'évite une nuit.",
    after: 55 },
  // Réponse à une réponse : `parent_id` désigne `cr-1`, pas une racine.
  { post_id: "p-1", author_id: "u-aminata", parent_id: "cr-1",
    text: "Pareil, et c'est exactement ce que fait un linter quand on le laisse faire son travail.",
    after: 70 },
];

export const DEMO_COMMENT_REPLIES: Comment[] = RAW_REPLIES
  .filter((r) => USER_IDS.has(r.author_id))
  .map((r, i) => {
    const id = `cr-${i + 1}`;
    // Un parent qui répond à un autre commentaire **de ce même jeu**
    // (une réponse à une réponse) est légitime ; un parent vers un
    // commentaire racine doit vivre sur la même publication. Tout le
    // reste est un rattachement faux qu'on refuse plutôt que d'afficher
    // un fil qui ment.
    const knownReply = r.parent_id.startsWith("cr-");
    const parent = knownReply
      ? r.parent_id
      : parentFits(r.parent_id, r.post_id)
        ? r.parent_id
        : null;

    return {
      id,
      post_id: r.post_id,
      author_id: r.author_id,
      parent_id: parent,
      text: r.text,
      created_at: ago(r.after * MIN),
    };
  });

/**
 * Les réactions sur les messages.
 *
 * Quelques-unes seulement, et **sur des messages qui existent**. Une
 * réaction sur un message absent est exactement le défaut qu'on refuse
 * partout ailleurs : une ligne qui pointe dans le vide et que
 * l'interface afficherait quand même, collée à la mauvaise bulle.
 */
export const DEMO_MESSAGE_REACTIONS: MessageReaction[] = [
  { id: "mr-1", target_type: "group_message", target_id: "gm-2", user_id: "u-koffi",
    emoji: "\u2705", created_at: ago(44 * MIN) },
  { id: "mr-2", target_type: "group_message", target_id: "gm-2", user_id: "u-thabo",
    emoji: "\u2764\uFE0F", created_at: ago(42 * MIN) },
  { id: "mr-3", target_type: "group_message", target_id: "gm-9", user_id: "u-zainab",
    emoji: "\u{1F602}", created_at: ago(88 * MIN) },
  { id: "mr-4", target_type: "direct_message", target_id: "dm-4", user_id: "u-koffi",
    emoji: "\u2705", created_at: ago(36 * MIN) },
];

/**
 * Les épingles.
 *
 * Un seul, et il est posé par le lecteur de démonstration : un épingle
 * qu'on ne peut pas retirer depuis l'interface où on veut le montrer
 * serait une fonctionnalité non démontrable.
 */
export const DEMO_MESSAGE_PINS: MessagePin[] = [
  {
    id: "mp-1",
    target_type: "group_message",
    target_id: "gm-2",
    user_id: "u-koffi",
    created_at: ago(40 * MIN),
  },
];

/**
 * Les stories.
 *
 * Six, dont une **périmée** : une démo où toutes les stories sont
 * vivantes ne montre jamais le filtre d'expiration, donc ne prouve
 * rien. La périmée est là pour qu'on voie la liste la retirer.
 *
 * `media_url` est vide : une story sans média se lit quand même, et
 * c'est le cas que le moteur doit savoir afficher sans planter. Le
 * stockage configuré plus tard remplira la colonne.
 */
/*
 * Les stories de démonstration se datent **par rapport à maintenant**, pas
 * par rapport à l'ancre `t0` du reste du jeu de données.
 *
 * Une story vit 24 h, et la démo est datée d'un jour fixe : ancrées sur
 * `t0`, les trois stories étaient périmées dès le lendemain du seed, donc
 * retirées du store au chargement. Le rail de la démonstration ne montrait
 * plus qu'un bouton « Ta story » vide, et publier semblait n'avoir rien
 * fait — alors que tout fonctionnait en base. Une démonstration doit rester
 * vivante quel que soit le jour où on l'ouvre.
 */
const nowMs = Date.now();
const fromNow = (ms: number): string => new Date(nowMs + ms).toISOString();

export const DEMO_STORIES: Story[] = [
  {
    id: "s-1",
    author_id: "u-koffi",
    caption: "Le registre des coopératives tourne enfin. Trois jours de retard, un typage strict, et cette boucle.",
    media_url: "",
    audience: "public" as const,
    created_at: fromNow(-3 * HOUR),
    // Vivante : encore vingt heures, comme une story qui vient d'être
    // postée.
    expires_at: fromNow(21 * HOUR),
  },
  {
    id: "s-2",
    author_id: "u-aminata",
    caption: "Présentation de mon modèle aujourd'hui. J'espère que mes coefficients ne surapprennent pas.",
    media_url: "",
    audience: "public" as const,
    created_at: fromNow(-50 * MIN),
    expires_at: fromNow(23 * HOUR),
  },
  {
    id: "s-4",
    author_id: "u-zainab",
    caption: "Nouveau composant : une date qui se lit au pouce. Vos retours ?",
    media_url: "",
    audience: "public" as const,
    created_at: fromNow(-2 * HOUR),
    expires_at: fromNow(22 * HOUR),
  },
  {
    id: "s-5",
    author_id: "u-chioma",
    caption: "Démo de l'appli de tontine ce soir à Lagos. Entrée libre.",
    media_url: "",
    audience: "public" as const,
    created_at: fromNow(-5 * HOUR),
    expires_at: fromNow(19 * HOUR),
  },
  {
    id: "s-6",
    author_id: "u-youssef",
    caption: "Zéro alerte cette nuit. Je ne touche plus à rien.",
    media_url: "",
    audience: "public" as const,
    created_at: fromNow(-7 * HOUR),
    expires_at: fromNow(17 * HOUR),
  },
  {
    id: "s-3",
    author_id: "u-thabo",
    caption: "Writeup du CTF publié. L'injection était encore dans un ORDER BY concaténé.",
    media_url: "",
    audience: "public" as const,
    created_at: fromNow(-2 * 24 * HOUR),
    // Périmée : elle ne doit apparaître nulle part, ni dans le rail, ni
    // dans le compteur de stories.
    expires_at: fromNow(-4 * HOUR),
  },
].filter((s) => USER_IDS.has(s.author_id));

/* ── Lives (migration 110) ───────────────────────────────────────────
   Le salon en direct de la maquette : Thabo débogue en direct. Vivant
   (commencé il y a 12 minutes, encore en direct), avec le chat qui
   monte et les réactions déjà posées. */

export const DEMO_LIVES: Live[] = [
  {
    id: "lv-1",
    host_id: "u-thabo",
    community_id: null,
    title: "Débogage en direct",
    state: "en_direct" as const,
    started_at: fromNow(-12 * MIN),
    ended_at: null,
    stage: "voix" as const,
    prompt: "Pourquoi ce test passe-t-il une fois sur deux ?",
    // Thabo n'est pas une vraie personne : son salon reste listé.
    host_seen_at: "2999-01-01T00:00:00.000Z",
  },
].filter((l) => USER_IDS.has(l.host_id));

/** Un rendez-vous dans `days` jours, à l'heure ronde donnée. */
const eventAt = (days: number, hour: number, minutes: number) => {
  const start = new Date(nowMs);
  start.setDate(start.getDate() + days);
  start.setHours(hour, 0, 0, 0);
  return {
    starts_at: start.toISOString(),
    ends_at: new Date(start.getTime() + minutes * MIN).toISOString(),
    created_at: fromNow(-2 * 24 * HOUR),
  };
};

export const DEMO_EVENTS: EventRow[] = [
  { id: "ev-6", host_id: "u-koffi", title: "Corriger la pagination du fil", kind: "tache" as const, ...eventAt(1, 9, 60), place: "", url: null, description: "Le deuxième appel renvoie les mêmes lignes. Vérifier le curseur.", visibility: "prive" as const, repo: "koffi/devnet-cli" },
  { id: "ev-1", host_id: "u-aminata", title: "Nettoyer un jeu de données en vrai", kind: "atelier" as const, ...eventAt(1, 18, 90), place: "En ligne", url: null, description: "On part d'un CSV sale et on finit avec un tableau exploitable. Viens avec ton éditeur ouvert." },
  { id: "ev-2", host_id: "u-zainab", title: "Revue d'interfaces, écran partagé", kind: "direct" as const, ...eventAt(1, 20, 60), place: "En ligne", url: null, description: "Tu montres ton écran, on commente ensemble : contraste, hiérarchie, clavier." },
  { id: "ev-3", host_id: "u-koffi", title: "Café code", kind: "rencontre" as const, ...eventAt(3, 10, 180), place: "Abidjan, Cocody", url: null, description: "Chacun avance sur son projet, on s'entraide. Débutants bienvenus." },
  { id: "ev-4", host_id: "u-chioma", title: "48 h pour une appli hors ligne", kind: "hackathon" as const, ...eventAt(6, 9, 2880), place: "En ligne", url: null, description: "Par équipe de trois. Une seule contrainte : l'application doit servir sans réseau." },
  { id: "ev-5", host_id: "u-thabo", title: "Lire du Rust sans avoir peur", kind: "atelier" as const, ...eventAt(8, 19, 60), place: "En ligne", url: null, description: "Propriété, emprunts et durées de vie sur un seul petit programme." },
].filter((e) => USER_IDS.has(e.host_id)).map((e) => ({
  visibility: "public" as const,
  project_id: null,
  repo: "",
  done_at: null,
  live_id: null,
  ...e,
}));

export const DEMO_EVENT_ATTENDEES = ([
  ["ev-1", ["u-aminata", "u-koffi", "u-youssef", "u-marcus"]],
  ["ev-2", ["u-zainab", "u-chioma", "u-aminata"]],
  ["ev-3", ["u-koffi", "u-thabo"]],
  ["ev-4", ["u-chioma", "u-zainab", "u-thabo", "u-youssef", "u-marcus"]],
  ["ev-5", ["u-thabo"]],
] as const).flatMap(([event_id, users]) =>
  users.filter((id) => USER_IDS.has(id)).map((user_id) => ({ event_id, user_id, created_at: fromNow(-24 * HOUR) })),
);

export const DEMO_LIVE_MESSAGES: LiveMessage[] = [
  { id: "lm-1", live_id: "lv-1", author_id: "u-koffi", body: "le seed est dans la boucle, c'est ça", created_at: fromNow(-8 * MIN) },
  { id: "lm-2", live_id: "lv-1", author_id: "u-aminata", body: "random.seed() avant chaque run ou une fois ?", created_at: fromNow(-6 * MIN) },
  { id: "lm-3", live_id: "lv-1", author_id: "u-zainab", body: "j'ai eu exactement ce bug en TS la semaine dernière", created_at: fromNow(-3 * MIN) },
  { id: "lm-4", live_id: "lv-1", author_id: "u-koffi", body: "regarde la ligne 42 👀", created_at: fromNow(-90_000) },
].filter((m) => USER_IDS.has(m.author_id));

export const DEMO_LIVE_REACTIONS: LiveReaction[] = [
  { live_id: "lv-1", user_id: "u-koffi", kind: "flamme" as const, count: 2, updated_at: fromNow(-2 * MIN) },
  { live_id: "lv-1", user_id: "u-aminata", kind: "coeur" as const, count: 1, updated_at: fromNow(-4 * MIN) },
  { live_id: "lv-1", user_id: "u-zainab", kind: "flamme" as const, count: 3, updated_at: fromNow(-1 * MIN) },
  { live_id: "lv-1", user_id: "u-youssef", kind: "eclair" as const, count: 1, updated_at: fromNow(-5 * MIN) },
].filter((r) => USER_IDS.has(r.user_id));
