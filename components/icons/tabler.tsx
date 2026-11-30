/**
 * Le jeu d'icônes de DevNet — Tabler Icons (MIT).
 *
 * Un seul fournisseur pour toute l'application : les glyphes sont des
 * composants Tabler, tracés sur une grille 24 × 24, avec le même poids
 * de trait partout. Aucun dessin maison ne subsiste, et aucun écran
 * n'importe une icône directement : `Icon` et `SectionIcon` restent les
 * deux seules portes d'entrée.
 *
 * Les noms sont ceux du produit, pas ceux de la bibliothèque. Changer
 * de famille d'icônes ne demande donc qu'un fichier — celui-ci.
 */
import type { TablerIcon } from "@tabler/icons-react";
import {
  IconActivity,
  IconAdjustments,
  IconAdjustmentsHorizontal,
  IconAlignLeft,
  IconArrowBackUp,
  IconArrowForwardUp,
  IconArrowLeft,
  IconBell,
  IconBolt,
  IconBookmark,
  IconChartLine,
  IconCheck,
  IconChecks,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconCode,
  IconCommand,
  IconCompass,
  IconCopy,
  IconCrop,
  IconDots,
  IconDownload,
  IconDroplet,
  IconEye,
  IconEyeOff,
  IconFile,
  IconFileText,
  IconFlag,
  IconFlame,
  IconFolder,
  IconGif,
  IconGitBranch,
  IconGitFork,
  IconHash,
  IconHeart,
  IconHelpCircle,
  IconHome,
  IconInfoCircle,
  IconKeyboard,
  IconLayoutGrid,
  IconLink,
  IconLock,
  IconLogout,
  IconMedal,
  IconMenu2,
  IconMessage,
  IconMessageCircle,
  IconMoon,
  IconMoodSmile,
  IconPackage,
  IconPalette,
  IconPencil,
  IconPhoto,
  IconPin,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerStop,
  IconPlayerTrackNext,
  IconPlus,
  IconPointer,
  IconRefresh,
  IconRepeat,
  IconRosetteDiscountCheck,
  IconSearch,
  IconSend,
  IconServer2,
  IconShare3,
  IconShieldCheck,
  IconStack2,
  IconStar,
  IconSticker,
  IconSun,
  IconTarget,
  IconTerminal2,
  IconThumbUp,
  IconTool,
  IconTrash,
  IconTrophy,
  IconTypography,
  IconUserCircle,
  IconUserPlus,
  IconUsers,
  IconUsersGroup,
  IconVideo,
  IconVolume,
  IconVolumeOff,
  IconWorld,
  IconX,
  IconLifebuoy,
} from "@tabler/icons-react";

export type GlyphName =
  // sections
  | "feed"
  | "home"
  | "groups"
  | "users"
  | "messages"
  | "profile"
  | "search"
  | "notifications"
  | "settings"
  | "help"
  | "logout"
  | "dots"
  // gestes
  | "like"
  | "heart"
  | "comment"
  | "reply"
  | "share"
  | "repost"
  | "refresh"
  | "bookmark"
  | "follow"
  | "send"
  // primitives
  | "plus"
  | "close"
  | "check"
  | "check-double"
  | "edit"
  | "trash"
  | "copy"
  | "link"
  | "download"
  | "image"
  | "eye"
  | "eye-off"
  | "arrow-left"
  | "chevron-down"
  | "chevron-left"
  | "chevron-right"
  | "menu"
  | "compass"
  // développement
  | "code"
  | "terminal"
  | "branch"
  | "command"
  | "hash"
  | "package"
  | "server"
  | "bolt"
  | "layers"
  | "grid"
  | "cursor"
  | "keyboard"
  | "file"
  | "file-text"
  | "folder"
  | "stop"
  | "play"
  | "fork"
  // signaux
  | "pin"
  | "star"
  | "verified"
  | "globe"
  | "lock"
  | "flame"
  | "trophy"
  | "chart"
  | "medal"
  | "target"
  | "info"
  | "flag"
  | "smile"
  | "droplet"
  | "align"
  | "sun"
  | "moon"
  | "gif"
  | "video"
  | "pause"
  | "volume"
  | "volume-off"
  // surfaces
  | "studio"
  | "execute"
  | "sticker"
  | "activity"
  | "wrench"
  | "shield"
  // éditeur de statut
  | "undo"
  | "redo"
  | "text"
  | "pen"
  | "crop"
  | "filter";

export const GLYPHS: Record<GlyphName, TablerIcon> = {
  feed: IconLayoutGrid,
  home: IconHome,
  groups: IconUsersGroup,
  users: IconUsers,
  messages: IconMessageCircle,
  profile: IconUserCircle,
  search: IconSearch,
  notifications: IconBell,
  settings: IconAdjustmentsHorizontal,
  help: IconHelpCircle,
  logout: IconLogout,
  dots: IconDots,
  like: IconThumbUp,
  heart: IconHeart,
  comment: IconMessage,
  reply: IconArrowBackUp,
  share: IconShare3,
  repost: IconRepeat,
  refresh: IconRefresh,
  bookmark: IconBookmark,
  follow: IconUserPlus,
  send: IconSend,
  plus: IconPlus,
  close: IconX,
  check: IconCheck,
  "check-double": IconChecks,
  edit: IconPencil,
  trash: IconTrash,
  copy: IconCopy,
  link: IconLink,
  download: IconDownload,
  image: IconPhoto,
  eye: IconEye,
  "eye-off": IconEyeOff,
  "arrow-left": IconArrowLeft,
  "chevron-down": IconChevronDown,
  "chevron-left": IconChevronLeft,
  "chevron-right": IconChevronRight,
  menu: IconMenu2,
  compass: IconCompass,
  code: IconCode,
  terminal: IconTerminal2,
  branch: IconGitBranch,
  command: IconCommand,
  hash: IconHash,
  package: IconPackage,
  server: IconServer2,
  bolt: IconBolt,
  layers: IconStack2,
  grid: IconLayoutGrid,
  cursor: IconPointer,
  keyboard: IconKeyboard,
  file: IconFile,
  "file-text": IconFileText,
  folder: IconFolder,
  stop: IconPlayerStop,
  play: IconPlayerPlay,
  fork: IconGitFork,
  pin: IconPin,
  star: IconStar,
  verified: IconRosetteDiscountCheck,
  globe: IconWorld,
  lock: IconLock,
  flame: IconFlame,
  trophy: IconTrophy,
  chart: IconChartLine,
  medal: IconMedal,
  target: IconTarget,
  info: IconInfoCircle,
  flag: IconFlag,
  smile: IconMoodSmile,
  droplet: IconDroplet,
  align: IconAlignLeft,
  sun: IconSun,
  moon: IconMoon,
  gif: IconGif,
  video: IconVideo,
  pause: IconPlayerPause,
  volume: IconVolume,
  "volume-off": IconVolumeOff,
  studio: IconPalette,
  execute: IconPlayerTrackNext,
  sticker: IconSticker,
  activity: IconActivity,
  wrench: IconTool,
  shield: IconShieldCheck,
  undo: IconArrowBackUp,
  redo: IconArrowForwardUp,
  text: IconTypography,
  pen: IconPencil,
  crop: IconCrop,
  filter: IconAdjustments,
};
