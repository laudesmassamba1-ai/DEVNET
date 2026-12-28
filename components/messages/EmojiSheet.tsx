"use client";

import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { FxIcon } from "@/components/flamme/FxIcon";
import { RemoteImage } from "@/components/RemoteImage";
import { EMOJI_FAMILIES, findEmojis, noteEmoji, recentEmojis } from "@/lib/emojis";
import { fold } from "@/lib/fold";

/** Un emoji créé pour un salon. */
export type HouseEmoji = { id: string; name: string; url: string };

/** Tous les emojis, les derniers utilisés d'abord. */
export function EmojiSheet({ open, onClose, onPick, extra }: { open: boolean; onClose: () => void; onPick: (emoji: string) => void; extra?: { label: string; emojis: HouseEmoji[] } }) {
  const [recent] = useState(() => (typeof window === "undefined" ? [] : recentEmojis()));
  const [word, setWord] = useState("");
  const asked = fold(word.trim());
  const house = (extra?.emojis ?? []).filter((one) => !asked || one.name.includes(asked));
  const pick = (emoji: string) => {
    if (!emoji.startsWith("e:")) noteEmoji(emoji);
    onPick(emoji);
    onClose();
  };
  const found = asked ? findEmojis(asked) : null;
  const families: { label: string; emojis: string[] }[] = found ? (found.length > 0 ? [{ label: "Trouvés", emojis: found.map((one) => one.emoji) }] : []) : recent.length > 0 ? [{ label: "Derniers utilisés", emojis: recent }, ...EMOJI_FAMILIES] : EMOJI_FAMILIES;
  return (
    <Sheet open={open} onClose={onClose} title="Réagir" stacked>
      <label className="ms-pick__q"><FxIcon name="search" size={18} /><input aria-label="Chercher un emoji" value={word} onChange={(e) => setWord(e.target.value)} placeholder="Chercher : feu, bravo, cœur" /></label>
      <div className="ms-emojis">
        {asked && families.length === 0 && house.length === 0 ? <p className="lvs-note">Aucun emoji à ce nom.</p> : null}
        {extra && house.length > 0 ? (
          <section>
            <h3>{extra.label}</h3>
            <div>
              {house.map((one) => (
                <button key={one.id} type="button" aria-label={`:${one.name}:`} title={`:${one.name}:`} onClick={() => pick(`e:${one.id}`)}>
                  <RemoteImage src={one.url} alt="" width={28} height={28} loading="lazy" />
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {families.map((family) => (
          <section key={family.label}>
            <h3>{family.label}</h3>
            <div>{family.emojis.map((emoji) => <button key={emoji} type="button" aria-label={`Réagir ${emoji}`} onClick={() => pick(emoji)}>{emoji}</button>)}</div>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
