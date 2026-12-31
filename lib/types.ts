/**
 * Types du domaine DevNet.
 * Miroir des tables définies dans schema.sql.
 *
 * Les types du **stade** et des **rôles recherchés** vivent dans
 * `lib/match.ts`, avec les règles qui les utilisent : ce fichier les
 * réimporte pour que `Project` les porte sans en dupliquer la définition.
 */

import type { ProjectStage, SeekingRole } from "./match";
import type { VerificationStatus } from "./verification";

/** Le fragment de code publié (§4) — il a **tourné** au moins une fois. */
export interface Snippet {
  id: string;
  author_id: string;
  title: string;
  language: string;
  code: string;
  /** Sortie observée lors de la dernière exécution réussie. */
  output: string;
  ran_at: string | null;
  created_at: string;
}

/**
 * Une proposition de correction **ancrée sur une ligne** (§5).
 *
 * `original` est figé au moment de la proposition : si le fichier change,
 * la proposition reste lisible au lieu de pointer dans le vide.
 */
export interface ReviewCorrection {
  id: string;
  project_id: string;
  path: string;
  line_no: number;
  original: string;
  proposed: string;
  language: string;
  author_id: string;
  status: "proposee" | "acceptee" | "refusee";
  comment: string;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
}

/** Une tâche de l'équipe, en trois colonnes (§7). */
export interface ProjectTask {
  id: string;
  project_id: string;
  title: string;
  body: string;
  status: "todo" | "doing" | "done";
  position: number;
  assignee: string | null;
  language: string;
  created_by: string;
  done_at: string | null;
  created_at: string;
}

/** Une candidature à un projet (§6). Acceptée, elle crée une preuve. */
export interface ProjectApplication {
  id: string;
  project_id: string;
  user_id: string;
  role: string;
  message: string;
  status: "attente" | "acceptee" | "refusee" | "retiree";
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
}

export type AccountType = "student" | "professional";

export type AvatarColor =
  | "av-lime"
  | "av-sage"
  | "av-pink"
  | "av-orange"
  | "av-violet";

/**
 * Lien externe déclaré sur un profil (portfolio, dépôt, site personnel).
 *
 * Une liste plutôt qu'un champ unique : un développeur a souvent *plusieurs*
 * adresses à montrer, et un seul champ « site web » finit toujours par
 * contenir trois liens collés à la main, illisibles et non cliquables.
 */
export interface ProfileLink {
  /** Étiquette courte — « GitHub », « Portfolio »… */
  label: string;
  /** URL absolue (ou relative normalisée en `https://` à l'enregistrement). */
  url: string;
}

export interface User {
  id: string;
  prenom: string;
  pseudo: string;
  email: string;
  filiere: string;
  niveau: string;
  langages: string[];
  avatar_color: AvatarColor;
  /** URL de la photo de profil ; absente ou vide = initiales. */
  avatar_url?: string;
  bio: string;
  /** Ville déclarée — placée sur la carte d'accueil. */
  ville: string;
  /** Pays déclaré — affiché sur le profil. */
  pays: string;
  /** Liens externes (migration 026). Absent des anciens profils. */
  links?: ProfileLink[];
  account_type: AccountType;
  verified: boolean;
  /**
   * Compte d'administration (décision de produit posée par la migration 037).
   *
   * Ce n'est pas un rôle de contenu : un modérateur de groupe ou de
   * communauté le reste porté par sa ligne d'adhésion. C'est un état du
   * **compte**, qui décide de deux choses — traiter les demandes de
   * vérification, et porter le cachet de base plutôt qu'une variante de
   * palier.
   */
  is_admin?: boolean;
  /** État de la dernière demande de vérification (`lib/verification.ts`). */
  verification_status?: VerificationStatus;
  /** Mot joint à la demande — relis par l'administration, jamais public. */
  verification_note?: string;
  followers: number;
  following: number;
  /** Préférence : accepter les photos et vidéos dans les messages privés. */
  dm_media?: boolean;
  created_at: string;
  /** Compte privé : ses publications ne vont qu'aux abonnés (migration 124). */
  is_private?: boolean;
  banner_url?: string;
  /** Ce que le membre cherche (migration 126, `lib/profile-extras.ts`). */
  open_to?: string[];
  /** Vide tant que l'accueil n'a pas été vu. */
  welcomed_at?: string | null;
}

export interface Post {
  id: string;
  author_id: string;
  /**
   * Les six champs suivants sont des **reliques**. Ils sont recopiés dans
   * le post à l'insertion, donc figés : changer de nom ou de filière les
   * laisse périmés sur tous les posts anciens. Ils subsistent en base
   * (colonnes `default ''`) pour que `select("*")` des anciens clients
   * ne casse pas, mais plus rien ne les écrit ni ne les lit — l'auteur
   * se lit par jointure, via `PostWithAuthor`.
   */
  author_name?: string;
  author_pseudo?: string;
  author_color?: AvatarColor;
  filiere?: string;
  niveau?: string;
  author_type?: string;
  text: string;
  /** Titre facultatif (migration 088). Vide quand la publication n'en a pas. */
  title?: string;
  has_code: boolean;
  code: string;
  lang: string;
  /**
   * Sortie de console recopiée à la publication (migration 087). Vide
   * quand la publication n'a pas de terminal : on n'invente pas une
   * exécution qui n'a pas eu lieu.
   */
  output?: string;
  /** Patch au format unifié (migration 087). Vide sans diff. */
  diff?: string;
  /** À qui parle la publication (migration 124). */
  visibility?: "public" | "abonnes" | "prive";
  /** Avertissement de l'auteur ; vide sinon. */
  content_warning?: string;
  /** Posée par la base quand le texte a changé. */
  edited_at?: string | null;
  /**
   * GIF joint, sous forme de **lien** https vers un fournisseur (Tenor,
   * Giphy). Vide si la publication n'en a pas. Aucun binaire n'est
   * stocké : le fournisseur peut retirer le GIF, le texte reste.
   */
  gif_url?: string;
  /** Description du GIF pour les lecteurs d'écran (≤ 300 caractères). */
  gif_alt?: string;
  /** Photo ou vidéo de la publication (migration 056) — URL du bucket `media`. */
  media_url?: string;
  /** `image`, `video`, ou vide quand la publication n'a pas de fichier. */
  media_type?: "" | "image" | "video" | "audio" | "file";
  /**
   * Article partagé (migration 082).
   *
   * Cinq champs recopiés au moment de la publication depuis l'Open Graph
   * du site : le fil ne contacte jamais un tiers en lisant une carte, et
   * un aperçu qui changerait chez la source ne réécrit pas un post déjà
   * publié. `link_url` vide = publication sans article.
   */
  link_url?: string;
  link_title?: string;
  link_description?: string;
  link_image?: string;
  link_site?: string;
  /** Cache, maintenu par le déclencheur `sync_post_likes`. Jamais écrit par le client. */
  likes: number;
  /**
   * Obsolète — conservé pour que `select("*")` des anciens clients ne
   * casse pas. Le like est une ligne dans `post_likes` ; l'interface
   * ne lit plus ce champ.
   */
  liked_by: string[];
  /** Cache, maintenu par le déclencheur `sync_post_comments`. */
  comments: number;
  /**
   * Nombre de réactions, cache du déclencheur `sync_post_reactions`.
   *
   * Le détail par emoji n'est **pas** sur le post : il se lit dans la
   * table `reactions` quand on ouvre le sélecteur. Ici on n'a besoin que
   * du total, donc on ne paie pas une requête par carte du fil.
   */
  reactions?: number;
  /** Nombre de reposts, cache du déclencheur `sync_post_reposts`. */
  reposts?: number;
  /**
   * Publication citée par celle-ci (migration 083).
   *
   * Une citation est une **nouvelle** publication : elle a son texte, son
   * auteur et ses réactions. L'original n'est pas dupliqué, il est
   * référencé — supprimer l'original détache la citation sans effacer le
   * commentaire.
   */
  quoted_post_id?: string | null;
  /** Nombre de citations, cache du déclencheur `sync_post_quotes`. */
  quotes?: number;
  /**
   * Publication republiée par celle-ci (migration 086). Null pour une
   * publication ordinaire. Le texte est celui de l'original, suivi d'une
   * mention de son auteur ; supprimer l'original ne supprime pas la
   * republication, qui devient une publication ordinaire.
   */
  reposted_post_id?: string | null;
  /**
   * Hashtags du texte, extraits par le déclencheur `posts_sync_tags`.
   * Jamais écrit par le client — d'où sa présence ici : la valeur
   * existe dans la colonne, et c'est ce qui permet à la recherche de
   * filtrer dessus sans relire chaque texte.
   */
  tags?: string[];
  /**
   * Communauté à laquelle la publication est rattachée (migration 028).
   *
   * `null` (le cas courant) = publication de fil personnel. Une valeur
   * rattache la publication au fil d'une communauté ; la portée de
   * lecture et d'écriture suit alors `communities.visibility`.
   */
  community_id?: string | null;
  /** 148 : étiquette, état tenu par l'équipe, commentaires fermés, réponse retenue. */
  flair_id?: string | null;
  state?: "" | "attente" | "retire";
  state_note?: string;
  locked?: boolean;
  answer_id?: string | null;
  created_at: string;
}

/**
 * Un like est une **ligne**, pas un nombre.
 *
 * Tant que le like était un `int` mis à jour sur le post, il fallait
 * faire confiance au client pour l'incrémenter — ce que la RLS ne peut
 * pas interdire, puisqu'elle raisonne en lignes et non en colonnes. Ici
 * la clé primaire `(post_id, user_id)` rend le double like impossible
 * par construction, et le compteur n'est plus qu'un cache.
 */
export interface PostLike {
  post_id: string;
  user_id: string;
  created_at: string;
}

/**
 * Une réaction est une **ligne**, exactement comme un like.
 *
 * Une seule réaction par personne et par publication : la clé
 * `(post_id, user_id)` rend le double impossible par construction, et le
 * remplacement se fait en delete+insert — le compteur par emoji est un
 * cache dérivé, jamais écrit par le client.
 *
 * Le jeu de réactions affiché est déclaré dans l'interface, pas ici :
 * il ne doit pas diverger entre écran, démo et base.
 */
export interface Reaction {
  post_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

/**
 * Une reprise **historique**, antérieure à la migration 086.
 *
 * Depuis 086, republier crée une publication (`posts.reposted_post_id`)
 * au nom de celui qui republie. La table `reposts` reste lue pour les
 * lignes existantes — le fil les affiche avec l'attribution « a
 * republié » — et le compteur additionne les deux sources.
 */
export interface Repost {
  post_id: string;
  user_id: string;
  created_at: string;
}

/**
 * Un commentaire n'est jamais réécrit : il est supprimé ou posté à
 * nouveau. C'est pourquoi il n'existe pas de politique `update` sur
 * `comments` — l'historique ne se réécrit pas.
 */
export interface Comment {
  id: string;
  post_id: string;
  author_id: string | null;
  text: string;
  /**
   * Le commentaire parent direct. Les réponses peuvent s'imbriquer ;
   * l'interface reconstruit l'arborescence à partir de cette référence.
   */
  parent_id?: string | null;
  /** GIF joint (migration 054) — `https` uniquement, comme les messages. */
  gif_url?: string;
  gif_alt?: string;
  /** Sticker joint — un identifiant du catalogue, jamais un caractère. */
  sticker_id?: string | null;
  created_at: string;
  /** 148 : votes, correction, épingle et retrait par l'équipe. */
  score?: number;
  state?: "" | "retire";
  state_note?: string;
  pinned?: boolean;
  edited_at?: string | null;
}

/** Un commentaire avec son auteur résolu, pour l'affichage. */
export type CommentWithAuthor = Comment & {
  author: AuthorWithBadge | null;
};

/** Un lien de suivi. `follower_id` <> `followee_id` est garanti par la base. */
export interface Follow {
  follower_id: string;
  followee_id: string;
  created_at: string;
}

/**
 * Un signet.
 *
 * Une **ligne**, comme le like : la clé `(post_id, user_id)` interdit
 * d'enregistrer deux fois la même publication. Et la lecture est
 * privée — un signet est une liste de lecture, elle décrit ce que
 * quelqu'un a choisi de garder, et personne n'a à le savoir.
 */
export interface Bookmark {
  post_id: string;
  user_id: string;
  created_at: string;
}

/** Ce qu'une réaction de message peut viser. */
export type MessageTarget = "direct_message" | "group_message";

/**
 * Une réaction sur un message, quel qu'il soit.
 *
 * Une seule table pour le privé et le groupe : c'est le choix déjà posé
 * pour les signalements (migration 011). `target_id` ne peut donc pas
 * porter de clé étrangère — il désigne tantôt une ligne de
 * `direct_messages`, tantôt une de `group_messages`.
 */
export interface MessageReaction {
  id: string;
  target_type: MessageTarget;
  target_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

/** Un épingle — comme un signet, il est privé à celui qui l'a posé. */
export interface MessagePin {
  id: string;
  target_type: MessageTarget;
  target_id: string;
  user_id: string;
  created_at: string;
}

/**
 * Une story.
 *
 * `expires_at` est ce qui la distingue d'une publication : elle
 * disparaît, donc ce qu'elle dit n'a pas besoin d'être vrai demain.
 */
export type StoryAudience = "public" | "followers" | "private";

export interface Story {
  id: string;
  author_id: string;
  caption: string;
  media_url: string;
  audience: StoryAudience;
  created_at: string;
  expires_at: string;
  /** Bande-son de fond (migration 141) : adresse éventuelle sur le stockage, type et crédit. */
  audio_url?: string;
  audio_kind?: string;
  audio_title?: string;
  audio_artist?: string;
}

/* ── Lives (migration 110) ─────────────────────────────────────────── */

export interface Live {
  id: string;
  host_id: string;
  community_id: string | null;
  title: string;
  state: "en_direct" | "termine";
  started_at: string;
  ended_at: string | null;
  /** Ce que l'hôte montre (migration 113). */
  stage: LiveStage;
  /** La question que l'hôte épingle au-dessus du chat ; vide = aucune. */
  prompt: string;
  /** Dernier signe de vie de l'hôte : un direct abandonné cesse d'être listé. */
  host_seen_at: string;
  /** Ce dont on parle : un chemin de DevNet et son nom (migration 122). */
  pin_href?: string;
  pin_title?: string;
  /** Le plus de personnes réunies en même temps. */
  peak?: number;
  /** Secondes entre deux messages d'une même personne ; 0 = libre (migration 123). */
  slow_s?: number;
  /** Le message que l'hôte met en avant. */
  spot_id?: string | null;
  /** L'appareil qui diffuse (migration 123). */
  air_id?: string | null;
}

export type LiveStage = "voix" | "camera" | "ecran";

/** `demande` et `invite` attendent l'autre ; `accord` monte ; `scene` est à l'antenne (migration 122). */
export type LiveGuestState = "demande" | "invite" | "accord" | "scene";

export interface LiveGuest {
  live_id: string;
  user_id: string;
  state: LiveGuestState;
  mic_on: boolean;
  cam_on: boolean;
  hushed: boolean;
  created_at: string;
}

export type LiveGuestWithUser = LiveGuest & { user: UserLite | null };

/** Une étape de la connexion entre l'hôte et un spectateur (migration 113). */
export interface LiveSignal {
  id: string;
  live_id: string;
  from_id: string;
  to_id: string;
  session: string;
  kind: "demande" | "offre" | "reponse" | "fin" | "montee" | "retour";
  payload: string;
  created_at: string;
}

/** Un rendez-vous de l'agenda (migration 112). */
export type EventKind = "direct" | "atelier" | "rencontre" | "hackathon" | "tache";

export interface EventRow {
  id: string;
  host_id: string;
  title: string;
  kind: EventKind;
  starts_at: string;
  ends_at: string;
  place: string;
  url: string | null;
  description: string;
  created_at: string;
  /** Une tâche est privée par défaut (migration 113). */
  visibility: "prive" | "public";
  project_id: string | null;
  /** `proprietaire/depot`, ou vide. */
  repo: string;
  /** Une tâche se coche. */
  done_at: string | null;
  /** Le salon ouvert pour un direct programmé. */
  live_id: string | null;
}

export interface AgendaEvent extends EventRow {
  host: UserLite | null;
  attendees: UserLite[];
  project?: { id: string; name: string } | null;
}

export interface LiveMessage {
  id: string;
  live_id: string;
  author_id: string;
  body: string;
  created_at: string;
  /** Retiré par l'hôte ou son auteur : le texte n'est plus en base. */
  hidden_at?: string | null;
}

/** Une personne, juste ce qu'il faut pour la montrer dans un direct. */
export type LivePerson = Pick<UserLite, "id" | "prenom" | "pseudo"> & {
  avatar_color?: string | null;
  avatar_url?: string | null;
};

/** Une manche : l'hôte demande, la salle répond (migration 123). */
export type LiveRoundKind = "sondage" | "quiz" | "pronostic" | "nuage" | "objectif" | "tirage";

/** Des voix par réponse, ou pour un nuage des mots et leur nombre. */
export type LiveTally = (number | [string, number])[];

export interface LiveRound {
  id: string;
  live_id: string;
  kind: LiveRoundKind;
  title: string;
  options: string[];
  state: "ouvert" | "ferme";
  target: number;
  base: number;
  goal_kind: LiveReactionKind;
  ends_at: string | null;
  answer: number | null;
  tally: LiveTally;
  voters: number;
  winners: string[];
  created_at: string;
  closed_at: string | null;
  /** Les gagnants, résolus. */
  won?: LivePerson[];
}

export interface LiveQuestion {
  id: string;
  live_id: string;
  author_id: string;
  body: string;
  state: "attente" | "antenne" | "repondue";
  votes: number;
  created_at: string;
  author: LivePerson | null;
  /** Je l'ai appuyée. */
  voted?: boolean;
}

export type LiveReactionKind = "flamme" | "coeur" | "eclair";

export interface LiveReaction {
  live_id: string;
  user_id: string;
  kind: LiveReactionKind;
  count: number;
  updated_at: string;
}

/** Un live avec son hôte résolu, pour le rail et le salon. */
export type LiveWithHost = Live & {
  host: UserLite | null;
  /** Communauté d'accueil, jointe pour l'afficher dans le rail. */
  community?: { name: string } | null;
  /** Personnes présentes dans la salle, hôte exclu ; absent = non lu. */
  listeners?: number;
};

/** Une story avec son auteur résolu, pour le rail et le lecteur. */
export type StoryWithAuthor = Story & { author: UserLite | null };

export type GroupRole = "owner" | "moderator" | "member";

/** L'adhésion à un groupe, en remplacement du tableau `groups.members`. */
export interface GroupMember {
  group_id: string;
  user_id: string;
  role: GroupRole;
  /** Rôle créé par le salon, en plus de `role`. */
  role_id?: string | null;
  joined_at: string;
  /** Le nom porté dans ce salon ; vide : le prénom (147). */
  nickname?: string;
  /** Jusqu'à quand cette personne ne peut pas écrire (147). */
  quiet_until?: string | null;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  category: string;
  emoji: string;
  created_by: string;
  members: string[];
  member_count: number;
  created_at: string;
  /** Qui peut entrer, et les règles du lieu (migration 127). */
  visibility?: "public" | "demande" | "secret";
  rules?: string;
  /** Migration 147 : l'allure du salon, le canal d'accueil et le réglage de départ. */
  photo_url?: string;
  banner_url?: string;
  welcome_channel?: string | null;
  default_notify?: "tout" | "mentions";
}

/**
 * Une **communauté** — l'équivalent « forum » d'un groupe.
 *
 * La distinction avec `Group` est délibérée : un groupe est une **salle**
 * (canaux, messages en temps réel), une communauté est un **fil public**
 * (des publications rattachées). On s'y abonne pour suivre un thème, on
 * ne s'y connecte pas pour discuter.
 *
 * `visibility` porte la portée du fil :
 * - `public`     : lisible et publiable par toute personne connectée ;
 * - `restricted` : lisible par tous, seule l'adhésion permet de publier ;
 * - `private`    : lisible et publiable par les membres seulement.
 */
export type CommunityRole = "owner" | "moderator" | "member";
export type CommunityVisibility = "public" | "restricted" | "private";

export interface CommunityMember {
  community_id: string;
  user_id: string;
  role: CommunityRole;
  joined_at: string;
  /** 148 : l'étiquette portée ici, et l'annonce des nouvelles publications. */
  flair_id?: string | null;
  notify?: boolean;
}

/** Une étiquette de publication ou de membre (148). */
export interface CommunityFlair {
  id: string;
  community_id: string;
  kind: "post" | "member";
  name: string;
  tone: number;
  staff_only: boolean;
  position: number;
}
export interface CommunityRule { id: string; community_id: string; title: string; body: string; position: number }
export interface CommunityGuide { id: string; community_id: string; title: string; body: string; position: number; updated_at: string }

export interface Community {
  id: string;
  /** Identifiant lisible et stable dans l'URL — jamais recalculé. */
  slug: string;
  name: string;
  description: string;
  /** Règlement intérieur, texte libre affiché en tête du fil. */
  rules: string;
  /** Icône du répertoire (nom lucide résolu par `asIconName`). */
  icon: string;
  visibility: CommunityVisibility;
  created_by: string;
  member_count: number;
  created_at: string;
  /** Migration 148. */
  photo_url?: string;
  banner_url?: string;
  topic?: string;
  welcome?: string;
  /** Ce que l'équipe relit avant parution. */
  approval?: "libre" | "nouveaux" | "tous";
  flair_required?: boolean;
}

/** Une communauté lue avec son créateur joint, pour l'en-tête. */
export interface CommunityWithAuthor extends Community {
  author?: UserLite | null;
}

export interface GroupMessage extends MessageLife {
  id: string;
  group_id: string;
  /** Canal de rattachement ; absent sur les messages écrits avant les canaux. */
  channel_id?: string | null;
  /** Message auquel celui-ci répond, s'il en est un. */
  reply_to_id?: string | null;
  author_id: string;
  author_name: string;
  author_color: AvatarColor;
  text: string;
  is_code: boolean;
  /** Sticker du catalogue joint (migration 053). */
  sticker_id?: string | null;
  /** GIF joint, lien https vers un fournisseur (migration 053). */
  gif_url?: string;
  gif_alt?: string;
  /** Photo ou vidéo jointe (migration 056) — URL du bucket `media`. */
  media_url?: string;
  media_type?: "" | "image" | "video" | "audio" | "file";
  /** Forme mesurée d'une note vocale (migration 104). */
  media_waveform?: string;
  /** Durée mesurée d'une note vocale, en millisecondes (migration 104). */
  media_duration_ms?: number;
  /** Dernière correction du message ; absent sur un message d'origine (094). */
  edited_at?: string | null;
  /** Le fil où il a été écrit ; vide dans le canal (147). */
  thread_id?: string | null;
  /** « rejoint » ou « epingle » : le salon parle, pas une personne (147). */
  event?: string;
  /** Écrit par un robot du salon (147). */
  webhook_id?: string | null;
  created_at: string;
}

// ── Canaux ──────────────────────────────────────

export type ChannelRole = "owner" | "moderator" | "member";

export interface Channel {
  id: string;
  group_id: string;
  slug: string;
  name: string;
  topic: string;
  position: number;
  is_private: boolean;
  created_by: string;
  created_at: string;
}

export interface ChannelMember {
  channel_id: string;
  user_id: string;
  role: ChannelRole;
  muted: boolean;
  joined_at: string;
  /**
   * Dernier instant lu dans ce canal (migration 017).
   *
   * C'est la source du « lu par n sur m » : un canal n'affiche pas de
   * double tick, parce qu'un double tick y signifierait « lu par
   * quelqu'un » — ce que personne ne croit en le voyant.
   */
  last_read_at?: string | null;
}

// ── Projets ─────────────────────────────────────

export type ProjectRole = "owner" | "maintainer" | "editor" | "viewer";
export type ProjectVisibility = "public" | "group" | "private";

export interface Project {
  id: string;
  group_id: string;
  created_by: string;
  name: string;
  slug: string;
  description: string;
  emoji: string;
  language: string;
  visibility: ProjectVisibility;
  default_branch: string;
  /**
   * Où en est le projet (§6). Un stade n'est pas une décoration : il dit
   * ce qu'on s'engage à faire en rejoignant, et il sert de seuil aux
   * filtres.
   */
  stage: ProjectStage;
  /** Le projet cherche-t-il des membres ? Sans cela, aucune compatibilité. */
  seeking: boolean;
  /** Langages recherchés — comparés aux **preuves**, pas aux déclarations. */
  demand_languages: string[];
  /** Rôles recherchés, dans le vocabulaire de `SEEKING_ROLES`. */
  demand_roles: SeekingRole[];
  created_at: string;
  /** Licence, et archivage en lecture seule (migration 128). */
  license?: string;
  archived_at?: string | null;
}

export interface ProjectMember {
  project_id: string;
  user_id: string;
  role: ProjectRole;
  added_at: string;
}

// ── Dépôt interne ───────────────────────────────

export interface GitCommit {
  sha: string;
  project_id: string;
  parent_sha: string;
  author_id: string;
  author_name: string;
  message: string;
  tree: string;
  files_changed: number;
  insertions: number;
  deletions: number;
  source: "internal" | "github";
  created_at: string;
}

export interface GitRef {
  project_id: string;
  name: string;
  kind: "branch" | "tag";
  sha: string;
  updated_at: string;
}

/**
 * L'état des fichiers à un commit donné.
 *
 * Un commit ne porte que le nom de son arbre — c'est le principe de git.
 * Sans cet instantané, on ne peut ni comparer deux commits, ni savoir s'il
 * reste des changements à enregistrer.
 */
export interface GitCommitFile {
  project_id: string;
  sha: string;
  path: string;
  content: string;
  blob_sha: string;
}

export interface GitFile {
  project_id: string;
  /**
   * Branche à laquelle appartient le fichier (migration 012).
   *
   * Une branche a son propre jeu de fichiers : c'est ce qui rend deux
   * branches comparables, donc ce qui rend une pull request possible.
   */
  branch: string;
  path: string;
  content: string;
  blob_sha: string;
  size: number;
  updated_by: string;
  updated_at: string;
}

// ── Connexions sortantes ────────────────────────

/**
 * L'état d'une connexion sortante.
 *
 * Trois valeurs, closes. `pending` couvre le cas où une destination a été
 * enregistrée mais pas encore confirmée (un tunnel pas encore joint, une
 * API jamais appelée) : l'afficher comme « active » serait un mensonge, et
 * la montrer comme « en erreur » le serait aussi — rien n'a encore échoué.
 */
export type ConnectionStatus = "active" | "pending" | "error";

/**
 * Une connexion à un service extérieur, **par personne**.
 *
 * La table s'appelait `github_connections` (004) du temps où GitHub était
 * la seule destination. Elle porte désormais plusieurs fournisseurs — le
 * `provider` les distingue, et `unique (user_id, provider)` garantit une
 * seule connexion par fournisseur et par personne.
 *
 * Le secret n'est **jamais** ici : `token_ref` est le nom sous lequel le
 * jeton est rangé dans un coffre. Une fuite de lecture ne donne pas d'accès.
 */
export interface GithubConnection {
  id: string;
  user_id: string;
  /** `github` | `vscode` | `api` | … */
  provider: string;
  /** Identité affichée : login GitHub, nom du tunnel, nom du service. */
  login: string;
  external_id: string;
  avatar_url: string;
  scopes: string[];
  /** Référence vers un coffre ; le jeton n'est jamais dans cette table. */
  token_ref: string;
  /** Destination (URL du tunnel, base d'API). Vide pour GitHub. */
  endpoint: string;
  status: ConnectionStatus;
  /** Dernier usage connu, `null` tant qu'on ne s'en est pas servi. */
  used_at: string | null;
  /** Ce que le fournisseur a renvoyé d'autre, sans forme imposée. */
  metadata: Record<string, unknown>;
  connected_at: string;
}

/**
 * Un dépôt GitHub du compte connecté, tel que l'écran le propose au
 * rattachement.
 *
 * On ne garde pas l'objet GitHub entier : l'écran n'a besoin que de quoi
 * montrer une liste lisible et écrire `owner/repo` dans un lien de projet.
 * Le reste (URLs d'API, compteurs, permissions) n'est jamais montré et
 * alourdirait la réponse pour rien.
 */
export interface GithubRepo {
  id: number;
  /** `propriétaire/dépôt`, la forme qui s'écrit dans un champ de lien. */
  full_name: string;
  owner: string;
  name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  description: string | null;
  language: string | null;
  /** Dernière poussée, pour trier « ce sur quoi on travaille ». */
  pushed_at: string | null;
}

/**
 * Un dépôt GitHub **public**, tel que vu par un visiteur d'un profil.
 *
 * Sortie de `/api/github/users/[login]/repos`, qui n'emploie ni cookie ni
 * jeton : les dépôts privés ne peuvent pas figurer ici, et `private` ne
 * fait même pas partie du champ — l'écran n'a aucun moyen de les afficher.
 */
export interface PublicGithubRepo {
  id: number;
  full_name: string;
  name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  fork: boolean;
  pushed_at: string | null;
}

/**
 * Le détail d'un dépôt GitHub, pour la page `/github/[owner]/[repo]`.
 *
 * Même principe que {@link GithubRepo} : on ne transporte que ce que
 * l'écran montre. Les URLs d'API et les objets imbriqués de GitHub
 * restent côté route.
 */
export interface GithubRepoDetail extends GithubRepo {
  homepage: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  size: number;
  updated_at: string | null;
  license: string | null;
}

/** Une entrée de l'arbre d'un dépôt (fichier ou répertoire). */
export interface GithubTreeEntry {
  path: string;
  type: "blob" | "tree" | "commit";
  size: number | null;
}

/** Une révision GitHub, réduite à ce que la liste affiche. */
export interface GithubCommitSummary {
  sha: string;
  message: string;
  author_name: string | null;
  author_login: string | null;
  date: string | null;
}

/** Une branche GitHub. */
export interface GithubBranchSummary {
  name: string;
  sha: string;
  protected: boolean;
}

/** Le contenu d'un fichier GitHub, déjà décodé en texte. */
export interface GithubFileContent {
  path: string;
  content: string;
  size: number;
  /** `true` quand GitHub n'a pas rendu tout le contenu (binaire ou trop gros). */
  truncated: boolean;
}

/**
 * Les charges de l'import « fichiers + historique ».
 *
 * Le fil n'envoie pas un instantané complet à chaque révision : la
 * première est `full`, les suivantes sont `delta` — les seuls chemins
 * ajoutés ou modifiés, plus la liste des supprimés. Rejouer l'historique
 * côté client reconstruit l'état cumulatif, ce qui garde la réponse
 * petite même pour un dépôt qui a beaucoup bougé.
 */
export interface GithubImportFile {
  path: string;
  content: string;
}

export interface GithubImportCommit {
  message: string;
  authorName: string;
  authorEmail: string;
  /** Horodatage du commit GitHub, en secondes. */
  when: number;
  mode: "full" | "delta";
  files: GithubImportFile[];
  deleted: string[];
}

export interface GithubImportPayload {
  owner: string;
  repo: string;
  branch: string;
  /** `true` si l'historique a été coupé à la borne d'import. */
  truncated: boolean;
  commits: GithubImportCommit[];
}

/**
 * Rattachement d'une publication à un projet.
 *
 * Un post appartient à **au plus un** projet : rattacher la même
 * publication à deux dépôts obligerait à choisir lequel afficher, et le
 * lecteur comprendrait mal.
 */
export interface PostProject {
  post_id: string;
  project_id: string;
}

export interface ProjectLink {
  id: string;
  project_id: string;
  user_id: string;
  owner: string;
  repo: string;
  default_branch: string;
  sync_mode: "manuel" | "pull" | "push" | "bidirectionnel";
  last_push_sha: string;
  last_pull_sha: string;
  last_synced_at: string | null;
  /** Dernier sha de branche vu sur GitHub (base de détection « GitHub a avancé »). */
  remote_sha: string;
  /** Tête DevNet au moment de la dernière synchro live. */
  local_sha: string;
  /** Cadence du polling, en secondes. */
  sync_interval_seconds: number;
  created_at: string;
}

// ── Notifications ──────────────────────────────

/**
 * Les quatre événements adressés à un compte.
 *
 * Une seule table les porte tous : ils partagent la même forme — un
 * destinataire, un auteur, une cible, une date — et c'est ce qui permet
 * d'en ajouter un cinquième sans migration.
 */
export type NotificationKind =
  | "like"
  | "follow"
  | "mention"
  | "comment"
  | "message"
  | "live"
  | "moderation"
  | "appeal"
  /** Quelqu'un te demande quelque chose, ou répond à ta demande (migration 124). */
  | "demande"
  | "reponse";

export interface Notification {
  id: string;
  /** Seul le destinataire peut la lire : c'est lui qui décide. */
  recipient_id: string;
  /** Absent si le compte de l'acteur a été supprimé. */
  actor_id: string | null;
  kind: NotificationKind;
  post_id: string | null;
  comment_id: string | null;
  conversation_id: string | null;
  /** Le canal de salon où l'on écrit : une ligne par canal (147). */
  channel_id?: string | null;
  /** Le direct annoncé aux abonnés (migration 122). */
  live_id?: string | null;
  /** L'écran où répondre à une demande (migration 124). */
  link_path?: string | null;
  /** Sanction visée par une décision de modération ou un recours. */
  sanction_id?: string | null;
  /**
   * Mention de code : la ligne source, et sa copie d'affichage.
   *
   * Une mention de publication garde `post_id` ; une mention de code
   * n'a pas de publication, elle porte ces quatre champs. Ils sont
   * optionnels pour ne pas obliger les anciens écrans à les connaître.
   */
  code_mention_id?: string | null;
  mention_message?: string | null;
  project_id?: string | null;
  code_path?: string | null;
  code_line?: number | null;
  created_at: string;
  /** La seule colonne que le client peut écrire. */
  read_at: string | null;
}

/**
 * Une mention de code envoyée depuis un dépôt.
 *
 * C'est le fait source : la notification en est la conséquence, produite
 * par le déclencheur `notify_code_mention` (migration 084).
 */
export interface CodeMention {
  id: string;
  project_id: string;
  path: string;
  line: number;
  message: string;
  author_id: string;
  recipient_id: string;
  created_at: string;
}

/** Une notification avec son auteur résolu, pour l'affichage. */
export type NotificationWithActor = Notification & { actor: AuthorWithBadge | null };

// ── Signalements ────────────────────────────────────

/**
 * Un signalement.
 *
 * **Une seule cible, jamais deux.** Les quatre colonnes `*_id` sont des
 * clés étrangères — donc `on delete cascade` : la suppression du contenu
 * signalé emporte le signalement, et l'écran n'affichera jamais une ligne
 * qui ne sait plus de quoi elle parle.
 *
 * `target_type` est une colonne **générée** en base : elle est déduite,
 * jamais écrite. Elle figure dans le type pour que l'écran n'ait pas à
 * la recalculer, mais elle ne se renseigne pas à la main.
 */
export interface Report {
  id: string;
  reporter_id: string;
  post_id: string | null;
  comment_id: string | null;
  message_id: string | null;
  story_id?: string | null;
  direct_message_id?: string | null;
  reported_user: string | null;
  /** Déduit par la base — jamais écrit par le client. */
  target_type: ReportTarget;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  resolved_at: string | null;
  created_at: string;
}

export type ReportTarget =
  | "post"
  | "comment"
  | "group_message"
  | "story"
  | "direct_message"
  | "user";

export type ReportReason =
  | "harassment"
  | "spam"
  | "hate"
  | "scam"
  | "other"
  | "threat"
  | "sexual"
  | "self_harm"
  | "doxxing"
  | "impersonation"
  | "malware"
  | "minor_safety"
  | "intellectual_property";

export type ReportStatus = "open" | "resolved" | "dismissed";

/**
 * Un signalement avec ce qu'il faut pour l'afficher.
 *
 * `can_classify` n'est pas une information stockée : c'est la RLS qui
 * décide de qui voit quoi, donc **la seule personne qui voit un
 * signalement sans pouvoir le classer est celle qui l'a écrit**. La
 * dérivation tient donc en une ligne — et surtout, elle ne peut pas
 * diverger de la base, puisqu'elle ne fait que relire sa règle au lieu
 * de la réinventer.
 */
export type ReportWithReporter = Report & {
  reporter: UserLite | null;
  can_classify: boolean;
};

// ── Présence ────────────────────────────────────

/**
 * Une session de travail : où en est **une personne** dans **un projet**.
 *
 * La clé est la paire `(project_id, user_id)` — jamais le chemin du
 * fichier. La 004 l'avait écrit « project_id:chemin », ce qui faisait de
 * la présence une propriété d'un fichier : deux membres sur le même
 * fichier tenaient une seule ligne, et le second effaçait le premier. La
 * migration 019 corrige la clé ; `file_path` est une colonne que l'on
 * met à jour, pas une identité.
 */
export interface ProjectSession {
  project_id: string;
  user_id: string;
  file_path: string;
  cursor: Record<string, number>;
  color: string;
  seen_at: string;
}

export interface Conversation {
  id: string;
  participants: string[];
  last_message: string;
  last_message_at: string;
  /** `groupe` : jusqu'à cent personnes (migration 146). Absent : à deux. */
  kind?: "duo" | "groupe";
  title?: string;
  about?: string;
  photo_url?: string;
  created_by?: string | null;
  created_at?: string;
  admins?: string[];
  only_admins_write?: boolean;
  only_admins_edit?: boolean;
  only_admins_add?: boolean;
  /** Durée de vie des nouveaux messages, en secondes ; 0 : ils restent. */
  ttl_s?: number;
  last_author?: string | null;
  last_event?: string;
  last_id?: string | null;
}

/** Ce qu'un message porte de plus depuis la migration 146, en privé comme en salon. */
export interface MessageLife {
  forwarded?: boolean;
  /** Personnes citées, parmi celles de la conversation. */
  mentions?: string[];
  media_name?: string;
  media_size?: number;
  /** Le texte porte la question, puis un choix par ligne. */
  poll?: "" | "un" | "plusieurs";
  poll_closed_at?: string | null;
}

export interface DirectMessage extends MessageLife {
  /** Supprimé pour tous : il n'en reste que la trace. */
  deleted_at?: string | null;
  expires_at?: string | null;
  /** Ce qui s'est passé dans le groupe ; vide pour un message écrit. */
  event?: string;
  event_targets?: string[];
  event_note?: string;
  id: string;
  conversation_id: string;
  /** Message auquel celui-ci répond, s'il en est un. */
  reply_to_id?: string | null;
  author_id: string;
  author_name: string;
  text: string;
  /** Bloc de code isolé, jamais interprété (migration 041). */
  is_code?: boolean;
  /** Dernière correction ; absent pour un message d'origine (041). */
  edited_at?: string | null;
  /** Story d'origine, quand le message est une réponse de story (050). */
  story_id?: string | null;
  /** Sticker du catalogue joint (migration 053). */
  sticker_id?: string | null;
  /** GIF joint, lien https vers un fournisseur (migration 053). */
  gif_url?: string;
  gif_alt?: string;
  /** Photo ou vidéo jointe (migration 056) — URL du bucket `media`. */
  media_url?: string;
  media_type?: "" | "image" | "video" | "audio" | "file";
  /** Forme mesurée d'une note vocale (migration 104). */
  media_waveform?: string;
  /** Durée mesurée d'une note vocale, en millisecondes (migration 104). */
  media_duration_ms?: number;
  created_at: string;
}

/**
 * L'adhésion à une conversation privée, déduite des participants.
 *
 * `last_read_at` (migration 017) est écrit par le **lecteur** : c'est la
 * seule colonne de cette table que le client a le droit de poser, et il
 * ne la pose que sur sa propre ligne.
 */
export interface ConversationMember {
  conversation_id: string;
  user_id: string;
  last_read_at?: string | null;
}

/**
 * Profil léger, pour les listes où on n'a pas besoin de tout.
 *
 * `filiere` et `niveau` en font partie : la carte de post affiche la
 * filière de son auteur, et la lire sur une colonne recopiée dans le
 * post la figerait au moment de la publication.
 */
export type UserLite = Pick<
  User,
  | "id"
  | "prenom"
  | "pseudo"
  | "avatar_color"
  | "avatar_url"
  | "account_type"
  | "verified"
  | "filiere"
  | "niveau"
  | "dm_media"
>;

/**
 * Le profil tel qu'il se lit sur `/u/[pseudo]`.
 *
 * `UserLite` sert aux listes où l'on a besoin de savoir **qui** parle : un
 * nom, un pseudo, une couleur. Sur un profil, il faut en plus pouvoir dire ce
 * que la personne fait — d'où `bio`, `langages` et la filière.
 *
 * `followers` et `following` sont des **caches**, pas la vérité : la vérité
 * ce sont les lignes de `follows`. Le déclencheur `sync_follows()` les
 * réécrit à chaque insertion et chaque suppression, donc ils ne peuvent pas
 * dériver — même raison que pour `posts.likes`.
 */
export type PublicProfile = UserLite &
  Pick<User, "bio" | "langages" | "ville" | "pays" | "links" | "followers" | "following" | "is_private" | "banner_url" | "open_to">;

/** Un post enrichi de son auteur via la jointure `users`. */
/**
 * Le repost qui a fait apparaître cette publication dans le fil.
 *
 * Le repost ne recopie ni le texte ni l'auteur : il **réaffiche** la
 * publication d'origine, avec la personne qui l'a reprise. C'est ce qui
 * distingue un repost d'une citation — et c'est pourquoi l'attribution
 * voyage avec la ligne de fil, pas avec le post.
 */
export interface RepostAttribution {
  id: string;
  prenom: string;
  pseudo: string;
  created_at: string;
}

/**
 * L'aperçu figé d'une publication citée.
 *
 * Un sous-ensemble volontairement borné : une carte de citation n'a pas
 * besoin de transporter les compteurs de l'original, ni ses réactions.
 * Lire moins, c'est aussi moins de charge pour une carte imbriquée.
 */
export interface QuotedPost {
  id: string;
  text: string;
  created_at: string;
  author: AuthorWithBadge | null;
  has_code?: boolean;
  code?: string;
  lang?: string;
  gif_url?: string;
  gif_alt?: string;
  media_url?: string;
  media_type?: "" | "image" | "video" | "audio" | "file";
  link_url?: string;
  link_title?: string;
  link_description?: string;
  link_image?: string;
  link_site?: string;
  quotes?: number;
}

/**
 * `feed_at` est l'instant qui ordonne la carte dans le fil.
 *
 * Il vaut `created_at` pour une publication ordinaire, et l'instant du
 * repost quand la carte vient d'un repost. Trier sur `created_at` ferait
 * remonter un post ancien à sa date d'origine — donc invisible — et le
 * curseur de pagination sauterait les cartes reprises.
 */
export type PostWithAuthor = Post & {
  author: AuthorWithBadge | null;
  reposted_by?: RepostAttribution | null;
  /** Aperçu de la publication citée, quand il a été joint à la lecture. */
  quoted?: QuotedPost | null;
  feed_at?: string;
  /** Où elle a été publiée, et son étiquette (148). */
  community?: Pick<Community, "id" | "slug" | "name" | "visibility"> | null;
  flair?: Pick<CommunityFlair, "id" | "name" | "tone"> | null;
  /** Ce que son auteur est dans la communauté où on la lit, et l'épingle. */
  author_role?: CommunityRole | null;
  author_flair?: Pick<CommunityFlair, "id" | "name" | "tone"> | null;
  is_pinned?: boolean;
};

/**
 * L'auteur d'une carte, avec de quoi peindre son cachet.
 *
 * `is_admin` porte l'anneau officiel ; `xp` est l'agrégat d'activité de
 * son auteur (voir `lib/author-badges.ts`) — la seule chose qui dise le
 * palier, puisque l'XP n'est jamais stockée. Un `xp` **absent** veut dire
 * « pas mesuré », et non « zéro » : c'est cette distinction qui fait
 * tomber un auteur sur le cachet de base au lieu du palier 1.
 */
export type AuthorWithBadge = UserLite & Pick<User, "is_admin"> & { xp?: number };

export const FILIERES = [
  "Informatique",
  "Génie Logiciel",
  "Réseaux & Télécoms",
  "Intelligence Artificielle",
  "Cybersécurité",
  "Data Science",
  "Autre",
] as const;

export const NIVEAUX = ["L1", "L2", "L3", "M1", "M2", "Doctorat"] as const;

export const LANGAGES = [
  "Python", "JavaScript", "Java", "C / C++", "PHP", "TypeScript",
  "Kotlin", "Dart", "Go", "Rust", "Swift", "SQL",
] as const;

export const AVATARS: AvatarColor[] = [
  "av-lime", "av-sage", "av-pink", "av-orange", "av-violet",
];