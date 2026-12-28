"use client";

import { useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { RemoteImage } from "@/components/RemoteImage";
import type { SalonApi } from "@/components/groups/salon/useSalon";
import { GroupPhoto } from "@/components/messages/PeerAvatar";
import { ACCESS } from "@/lib/groups/admin";
import { faceOf, kindIcon, nameOfChannel, readFolded, shelves, writeFolded, type SalonChannel } from "@/lib/groups/salon";
import { haptic } from "@/lib/haptics";
import { isMuted } from "@/lib/quiet";
import { toneFor } from "@/lib/ui/tone";

/** La colonne des canaux : le salon, puis ses rayons, avec ce qui reste à lire. */
export function ChannelList({ salon, openId, waiting, onOpen, onAbout, onSettings, onInvite, onAdd, onNotify, onRequests, children }: {
  salon: SalonApi;
  openId: string | null;
  /** Demandes d'entrée en attente. */
  waiting: number;
  onOpen: (channel: SalonChannel) => void;
  onAbout: (channel: SalonChannel) => void;
  onSettings: () => void;
  onInvite: () => void;
  onAdd: (category: string | null) => void;
  onNotify: () => void;
  onRequests: () => void;
  children?: React.ReactNode;
}) {
  const { group, channels, categories, board, rights, people } = salon;
  const [folded, setFolded] = useState<string[]>(() => (typeof window === "undefined" ? [] : readFolded(salon.id)));
  const hold = useRef(0);
  if (!group) return <div className="chans" />;
  const tone = toneFor(group.id);
  const flip = (id: string) => {
    const next = folded.includes(id) ? folded.filter((one) => one !== id) : [...folded, id];
    setFolded(next);
    writeFolded(salon.id, next);
  };
  const quiet = isMuted(salon.prefs?.muted_until);

  const row = (one: SalonChannel) => {
    const state = board[one.id];
    const muted = isMuted(state?.muted_until);
    const unread = (state?.unread ?? 0) > 0 && !muted;
    const name = nameOfChannel(one);
    return (
      <li key={one.id}>
        <button type="button" className={`chan${unread ? " unr" : ""}`} data-muted={muted || undefined} aria-current={openId === one.id ? "page" : undefined}
          aria-label={`${name}${unread ? `, ${state!.unread} non lu${state!.unread > 1 ? "s" : ""}` : ""}${state?.mentions ? `, ${state.mentions} pour toi` : ""}`}
          onClick={() => onOpen(one)} onContextMenu={(e) => { e.preventDefault(); onAbout(one); }}
          onPointerDown={(e) => { if (e.pointerType === "mouse") return; window.clearTimeout(hold.current); hold.current = window.setTimeout(() => { haptic("medium"); onAbout(one); }, 450); }}
          onPointerMove={() => window.clearTimeout(hold.current)} onPointerUp={() => window.clearTimeout(hold.current)} onPointerCancel={() => window.clearTimeout(hold.current)}>
          <FxIcon name={kindIcon(one)} size={19} /><span className="nm">{name}</span>
          {one.is_private && one.kind !== "texte" ? <FxIcon name="lock" size={14} /> : null}
          {muted ? <FxIcon name="belloff" size={15} /> : null}
          {state?.mentions ? <i className="sal-n">{state.mentions}</i> : null}
        </button>
        {one.kind === "vocal" && state?.voices.length ? (
          <ul className="vc">{state.voices.map((id) => { const who = people.get(id); return <li key={id}><Avatar name={who?.prenom ?? "?"} handle={who?.pseudo} color={who?.color} src={who?.photo} px={22} /><span>{who?.name ?? "Quelqu'un"}</span></li>; })}</ul>
        ) : null}
      </li>
    );
  };

  return (
    <nav className="chans" aria-label="Canaux du salon">
      <header className="sal-top" data-photo={group.banner_url ? true : undefined} style={{ "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
        {group.banner_url ? <RemoteImage src={group.banner_url} alt="" /> : null}
        <button type="button" className="sal-id" aria-haspopup="dialog" aria-label={`${group.name}, infos et réglages`} onClick={onSettings}>
          <GroupPhoto id={group.id} title={group.name} photo={faceOf(group)} px={46} />
          <span><b>{group.name}</b><small>{group.member_count} membre{group.member_count > 1 ? "s" : ""}, {ACCESS.find((one) => one.id === (group.visibility ?? "public"))?.label.toLowerCase()}</small></span>
          <FxIcon name="chev" size={18} />
        </button>
      </header>
      {salon.inside ? (
        <div className="sal-do">
          {rights.has("inviter") ? <button type="button" onClick={onInvite}><FxIcon name="users" size={18} />Inviter</button> : null}
          <button type="button" aria-label={quiet ? "Notifications du salon, en sourdine" : "Notifications du salon"} onClick={onNotify}><FxIcon name={quiet ? "belloff" : "bell"} size={18} />{quiet ? "Sourdine" : "Alertes"}</button>
        </div>
      ) : null}
      {waiting > 0 ? <button type="button" className="sal-wait" onClick={onRequests}><FxIcon name="hand" size={18} /><span>{waiting === 1 ? "Une personne veut entrer" : `${waiting} personnes veulent entrer`}</span><FxIcon name="chev" size={16} /></button> : null}
      {channels === null ? null : shelves(channels, categories).map(({ category, channels: rows }) => {
        if (category && rows.length === 0 && !rights.has("canaux")) return null;
        const shut = category !== null && folded.includes(category.id);
        // Un rayon plié laisse voir ce qui attend, et le canal ouvert.
        const shown = shut ? rows.filter((one) => one.id === openId || board[one.id]?.mentions || ((board[one.id]?.unread ?? 0) > 0 && !isMuted(board[one.id]?.muted_until))) : rows;
        return (
          <section key={category?.id ?? "seuls"} className="sal-shelf">
            {category ? (
              <div className="cat">
                <button type="button" aria-expanded={!shut} onClick={() => flip(category.id)}><FxIcon name="chev" size={15} /><span>{category.name}</span></button>
                {rights.has("canaux") ? <button type="button" className="ib" aria-label={`Ajouter un canal dans ${category.name}`} onClick={() => onAdd(category.id)}><FxIcon name="plus" size={17} /></button> : null}
              </div>
            ) : null}
            <ul>{shown.map(row)}</ul>
          </section>
        );
      })}
      {rights.has("canaux") && categories.length === 0 ? <button type="button" className="sal-add" onClick={() => onAdd(null)}><FxIcon name="plus" size={18} />Ajouter un canal</button> : null}
      {children}
    </nav>
  );
}
