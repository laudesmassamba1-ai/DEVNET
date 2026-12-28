"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { HouseEmoji } from "@/components/messages/EmojiSheet";

/** Les emojis du salon ouvert, par nom et par identifiant. */
export const HouseEmojis = createContext<ReadonlyMap<string, HouseEmoji>>(new Map());
/** Les rôles du salon ouvert, par le mot qui les cite : `relecteurs` → « Relecteurs ». */
export type HouseRole = { name: string; tone: number; mine: boolean };
export const HouseRoles = createContext<ReadonlyMap<string, HouseRole>>(new Map());
export const emojiMap = (list: HouseEmoji[]): Map<string, HouseEmoji> => new Map(list.flatMap((one) => [[one.name, one], [one.id, one]]));

function Glyph({ emoji }: { emoji: HouseEmoji }) {
  /* eslint-disable-next-line @next/next/no-img-element */
  return <img className="hs-e" src={emoji.url} alt={`:${emoji.name}:`} title={`:${emoji.name}:`} loading="lazy" decoding="async" />;
}

/** Un emoji de réaction : un caractère, ou `e:<id>` pour ceux du salon. */
export function ReactionGlyph({ emoji }: { emoji: string }) {
  const known = useContext(HouseEmojis);
  if (!emoji.startsWith("e:")) return emoji;
  const found = known.get(emoji.slice(2));
  // Un emoji retiré du salon : sa réaction reste, sans dessin.
  return found ? <Glyph emoji={found} /> : <span className="hs-gone" title="Emoji retiré du salon">?</span>;
}
export const reactionName = (emoji: string, known: ReadonlyMap<string, HouseEmoji>): string => (emoji.startsWith("e:") ? known.get(emoji.slice(2))?.name ?? "retirée" : emoji);

/** Remplace `:nom:` par l'emoji du salon, s'il existe. */
export function useHouseText(): (text: string, plain: (text: string) => ReactNode) => ReactNode {
  const known = useContext(HouseEmojis);
  return (text, plain) => {
    if (known.size === 0 || !text.includes(":")) return plain(text);
    return text.split(/(:[a-z0-9_]{2,24}:)/).map((part, i) => {
      const found = i % 2 === 1 ? known.get(part.slice(1, -1)) : undefined;
      return <span key={i}>{found ? <Glyph emoji={found} /> : plain(part)}</span>;
    });
  };
}
/** Rien que des emojis du salon : ils se montrent en grand. */
export function onlyHouse(text: string, known: ReadonlyMap<string, HouseEmoji>): boolean {
  const names = text.trim().match(/^(?:\s*:[a-z0-9_]{2,24}:)+$/) ? text.match(/[a-z0-9_]{2,24}/g) ?? [] : [];
  return names.length > 0 && names.length <= 6 && names.every((one) => known.has(one));
}
