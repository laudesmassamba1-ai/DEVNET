"use client";

import { Children, cloneElement, useLayoutEffect, useRef, type ReactElement } from "react";
import { drawPairs, linesOf, pairs, type Shape } from "@/lib/ui/morph";
import { smooth, stillness } from "@/lib/ui/motion";

/**
 * Les icônes du thème « flamme » — celles du prototype validé, à
 * l'identique (tracés Lucide, trait 1,9, bouts arrondis). Générées depuis
 * `.impeccable/mocks/prototype/index.html` (objet `I`).
 */
export type FxIconName = "house" | "cal" | "search" | "plus" | "users" | "user" | "bell" | "belloff" | "msg" | "send" | "up" | "down" | "repost" | "bookmark" | "share" | "more" | "phone" | "phoneoff" | "video" | "mic" | "micoff" | "smile" | "sticker" | "image" | "camera" | "file" | "code" | "poll" | "pin" | "play" | "pause" | "back" | "chev" | "x" | "hash" | "vol" | "screen" | "checks" | "check" | "inl" | "outr" | "star" | "fork" | "settings" | "link" | "edit" | "heart" | "award" | "git" | "head" | "sun" | "moon" | "flame" | "zap" | "eye" | "timer" | "lock" | "trend" | "course" | "help" | "flag" | "shield" | "logout" | "live" | "calplus" | "trash" | "copy" | "volx" | "todo" | "crown" | "reply" | "download" | "target" | "trophy" | "layers" | "cap" | "key" | "bulb" | "contrast" | "package" | "globe" | "info" | "verified" | "news" | "offline" | "inbox" | "device" | "book" | "hand" | "expand" | "shrink" | "msgoff" | "detach" | "dock" | "turtle" | "mega" | "brief";

const PATHS: Record<FxIconName, React.ReactNode> = {
  mega: (
    <><path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"/><path d="M8 6v8"/></>
  ),
  brief: (
    <><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect x="2" y="6" width="20" height="14" rx="2"/></>
  ),
  expand: (
    <><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></>
  ),
  shrink: (
    <><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></>
  ),
  msgoff: (
    <><path d="M20.5 14.9A9 9 0 0 0 9.1 3.5"/><path d="m2 2 20 20"/><path d="M5.6 5.6a9 9 0 0 0-1.6 10.5L2 22l5.9-1.9a9 9 0 0 0 10.5-1.7"/></>
  ),
  detach: (
    <><path d="M21 10V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5"/><rect x="13" y="13" width="9" height="7" rx="2"/><path d="m7 8 4 4M11 8.5V12H7.5"/></>
  ),
  dock: (
    <><path d="M21 10V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5"/><rect x="13" y="13" width="9" height="7" rx="2"/><path d="m11 12-4-4M7 11.5V8h3.5"/></>
  ),
  turtle: (
    <><path d="M12 6v6l3 2"/><path d="M21.8 14a10 10 0 1 1-4.1-10.2"/><path d="M18 8h4M18 11.5h2.5"/></>
  ),
  hand: (
    <><path d="M18 11V6a2 2 0 0 0-4 0"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></>
  ),
  house: (
    <><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></>
  ),
  cal: (
    <><path d="M8 2v4M16 2v4"/><rect x="3" y="4" width="18" height="18" rx="4"/><path d="M3 10h18M8 15h3M14 15h2"/></>
  ),
  search: (
    <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></>
  ),
  plus: (
    <><path d="M5 12h14"/><path d="M12 5v14"/></>
  ),
  users: (
    <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>
  ),
  user: (
    <><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>
  ),
  bell: (
    <><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/></>
  ),
  belloff: (
    <><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742"/><path d="m2 2 20 20"/><path d="M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05"/></>
  ),
  msg: (
    <><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></>
  ),
  send: (
    <><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></>
  ),
  up: (
    <><path d="M9 18v-6H5l7-7 7 7h-4v6H9z"/></>
  ),
  down: (
    <><path d="M15 6v6h4l-7 7-7-7h4V6h6z"/></>
  ),
  repost: (
    <><path d="m2 9 3-3 3 3"/><path d="M13 18H7a2 2 0 0 1-2-2V6"/><path d="m22 15-3 3-3-3"/><path d="M11 6h6a2 2 0 0 1 2 2v10"/></>
  ),
  bookmark: (
    <><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></>
  ),
  share: (
    <><path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/></>
  ),
  more: (
    <><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></>
  ),
  phone: (
    <><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></>
  ),
  phoneoff: (
    <><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="22" x2="2" y1="2" y2="22"/></>
  ),
  video: (
    <><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></>
  ),
  mic: (
    <><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></>
  ),
  micoff: (
    <><line x1="2" x2="22" y1="2" y2="22"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><line x1="12" x2="12" y1="19" y2="22"/></>
  ),
  smile: (
    <><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" x2="9.01" y1="9" y2="9"/><line x1="15" x2="15.01" y1="9" y2="9"/></>
  ),
  sticker: (
    <><path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M14 3v4a2 2 0 0 0 2 2h4"/><path d="M8 13h.01"/><path d="M16 13h.01"/><path d="M10 16s.8 1 2 1c1.3 0 2-1 2-1"/></>
  ),
  image: (
    <><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></>
  ),
  camera: (
    <><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></>
  ),
  file: (
    <><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></>
  ),
  code: (
    <><path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/></>
  ),
  poll: (
    <><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></>
  ),
  pin: (
    <><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></>
  ),
  play: (
    <><polygon points="6 3 20 12 6 21 6 3"/></>
  ),
  pause: (
    <><rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/></>
  ),
  back: (
    <><path d="m15 18-6-6 6-6"/></>
  ),
  chev: (
    <><path d="m6 9 6 6 6-6"/></>
  ),
  x: (
    <><path d="M18 6 6 18"/><path d="m6 6 12 12"/></>
  ),
  hash: (
    <><line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/></>
  ),
  vol: (
    <><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></>
  ),
  screen: (
    <><path d="m9 10 3-3 3 3"/><path d="M12 13V7"/><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M12 17v4"/><path d="M8 21h8"/></>
  ),
  checks: (
    <><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></>
  ),
  check: (
    <><path d="M20 6 9 17l-5-5"/></>
  ),
  inl: (
    <><path d="M17 7 7 17"/><path d="M17 17H7V7"/></>
  ),
  outr: (
    <><path d="M7 7h10v10"/><path d="M7 17 17 7"/></>
  ),
  star: (
    <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>
  ),
  fork: (
    <><circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9"/><path d="M12 12v3"/></>
  ),
  settings: (
    <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></>
  ),
  link: (
    <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></>
  ),
  edit: (
    <><path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/></>
  ),
  heart: (
    <><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></>
  ),
  award: (
    <><path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526"/><circle cx="12" cy="8" r="6"/></>
  ),
  git: (
    <><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/></>
  ),
  head: (
    <><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/></>
  ),
  sun: (
    <><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></>
  ),
  moon: (
    <><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></>
  ),
  flame: (
    <><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></>
  ),
  zap: (
    <><path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/></>
  ),
  eye: (
    <><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></>
  ),
  timer: (
    <><line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/></>
  ),
  lock: (
    <><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></>
  ),
  help: (
    <><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></>
  ),
  flag: (
    <><path d="M4 22V4s1-1 4-1 5 2 8 2 4-1 4-1v11s-1 1-4 1-5-2-8-2-4 1-4 1"/></>
  ),
  shield: (
    <><path d="M20 13c0 5-3.500 7.500-7.660 8.950a1 1 0 0 1-.67-.01C7.500 20.500 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.500-1.200 6.240-2.720a1.170 1.170 0 0 1 1.520 0C14.510 3.810 17 5 19 5a1 1 0 0 1 1 1z"/></>
  ),
  logout: (
    <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></>
  ),
  live: (
    <><circle cx="12" cy="12" r="2.500"/><path d="M7.760 16.240a6 6 0 0 1 0-8.480"/><path d="M16.240 7.760a6 6 0 0 1 0 8.480"/><path d="M4.930 19.070a10 10 0 0 1 0-14.140"/><path d="M19.070 4.930a10 10 0 0 1 0 14.140"/></>
  ),
  calplus: (
    <><path d="M8 2v4M16 2v4"/><path d="M21 12V8a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v10a4 4 0 0 0 4 4h5"/><path d="M3 10h18M18 15v6M15 18h6"/></>
  ),
  trash: (
    <><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></>
  ),
  copy: (
    <><rect x="9" y="9" width="13" height="13" rx="3"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></>
  ),
  volx: (
    <><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.400 1.400 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.400 1.400 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="m22 9-6 6M16 9l6 6"/></>
  ),
  todo: (
    <><rect x="3" y="4" width="18" height="17" rx="4"/><path d="m8 12.500 3 3 5.500-6.500"/></>
  ),
  reply: (
    <><path d="m9 17-5-5 5-5"/><path d="M4 12h9a7 7 0 0 1 7 7"/></>
  ),
  crown: (
    <><path d="m3 7 4.500 4L12 4l4.500 7L21 7l-1.800 11H4.800z"/></>
  ),
  course: (
    <><path d="M4 15a7.500 7.500 0 0 1 15 0"/><path d="m15.500 11.700 3.500 3.500 3.500-3.500"/><path d="M4 19.500h.01"/><path d="M8.500 19.500h11"/></>
  ),
  trend: (
    <><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></>
  ),
  download: (
    <><path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></>
  ),
  target: (
    <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></>
  ),
  trophy: (
    <><path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2"/><path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2"/><path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3"/></>
  ),
  layers: (
    <><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/></>
  ),
  cap: (
    <><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></>
  ),
  key: (
    <><path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/></>
  ),
  bulb: (
    <><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></>
  ),
  contrast: (
    <><circle cx="12" cy="12" r="10"/><path d="M12 18a6 6 0 0 0 0-12v12z"/></>
  ),
  package: (
    <><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/></>
  ),
  globe: (
    <><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></>
  ),
  info: (
    <><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></>
  ),
  verified: (
    <><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m16 9-5.5 5.5L8 12"/></>
  ),
  news: (
    <><path d="M15 18h-5"/><path d="M18 14h-8"/><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0v-9a2 2 0 0 1 2-2h2"/><rect width="8" height="4" x="10" y="6" rx="1"/></>
  ),
  offline: (
    <><path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/></>
  ),
  inbox: (
    <><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></>
  ),
  device: (
    <><rect x="6" y="2" width="12" height="20" rx="2" ry="2"/><path d="M12 18h.01"/></>
  ),
  book: (
    <><path d="M12 5v16"/><path d="M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z"/></>
  ),
};

/** Chaque trait mesure 1 : une icône se trace d'un seul réglage CSS. */
const DRAWN = {} as Record<FxIconName, ReactElement[]>;
const SHAPES = {} as Record<FxIconName, Shape[]>;
for (const name of Object.keys(PATHS) as FxIconName[]) {
  const strokes = Children.toArray((PATHS[name] as ReactElement<{ children: React.ReactNode }>).props.children) as ReactElement<Record<string, string>>[];
  DRAWN[name] = strokes.map((stroke) => cloneElement(stroke, { pathLength: "1" }));
  SHAPES[name] = strokes.map((stroke) => ({ tag: stroke.type as string, attrs: stroke.props }));
}

const MORPH = 340;

/**
 * Une icône. Quand son dessin change (menu et croix, copier et copié), les
 * traits de l'ancien deviennent ceux du nouveau, point par point
 * (`lib/ui/morph.ts`). Aucune icône ne se remplace d'un coup.
 */
export function FxIcon({
  name,
  size = 22,
  className,
  full,
  from = "bottom",
}: {
  name: FxIconName;
  size?: number;
  className?: string;
  /** L'état retenu : la matière monte dans le dessin (vote, signet, cœur). */
  full?: boolean;
  /** Le bord d'où la matière arrive. */
  from?: "bottom" | "top";
}) {
  const strokes = useRef<SVGGElement>(null);
  const ghost = useRef<SVGPathElement>(null);
  const before = useRef(name);

  useLayoutEffect(() => {
    const old = before.current;
    before.current = name;
    const real = strokes.current;
    const path = ghost.current;
    if (old === name || !real || !path || stillness()) return;
    // Dans une fenêtre détachée, c'est elle qui donne le rythme : la page peut être cachée.
    const view = path.ownerDocument.defaultView ?? window;
    const list = pairs(linesOf(old, SHAPES[old]), linesOf(name, SHAPES[name]));
    let frame = 0;
    const start = view.performance.now();
    real.style.visibility = "hidden";
    path.setAttribute("d", drawPairs(list, 0));
    const step = (now: number) => {
      const t = Math.max(0, now - start) / MORPH;
      if (t >= 1) return rest();
      path.setAttribute("d", drawPairs(list, smooth(t)));
      frame = view.requestAnimationFrame(step);
    };
    const rest = () => {
      view.cancelAnimationFrame(frame);
      real.style.visibility = "";
      path.removeAttribute("d");
    };
    frame = view.requestAnimationFrame(step);
    return rest;
  }, [name]);

  return (
    <svg
      className={className ? `fx-ic ${className}` : "fx-ic"}
      data-ic={name}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g ref={strokes}>{DRAWN[name]}</g>
      {full === undefined ? null : (
        <g className="fx-ic__fill" data-full={full} data-from={from} fill="currentColor">
          {DRAWN[name]}
        </g>
      )}
      <path ref={ghost} />
    </svg>
  );
}
