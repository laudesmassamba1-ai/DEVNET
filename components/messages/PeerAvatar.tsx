import { Avatar } from "@/components/Avatar";
import { isGroup, titleOf, type Peer } from "@/lib/conversations";
import { isOnline } from "@/lib/privacy";
import { toneFor } from "@/lib/ui/tone";
import { initials } from "@/lib/utils";

/** Le visage d'une conversation : la personne, la photo du groupe, ou ses deux premiers membres. */
export function PeerAvatar({ peer, px, seen }: { peer: Peer; px: number; seen?: string }) {
  if (!isGroup(peer.conv)) {
    return (
      <span className="ms-ava" data-on={isOnline(seen)} style={{ "--s": `${px}px` } as React.CSSProperties}>
        <Avatar name={peer.other?.prenom ?? "?"} handle={peer.other?.pseudo} color={peer.other?.avatar_color} src={peer.other?.avatar_url} px={px} />
      </span>
    );
  }
  return <GroupPhoto id={peer.conv.id} title={titleOf(peer)} photo={peer.conv.photo_url} px={px} />;
}

/** Un groupe a des coins : on le distingue d'une personne sans lire son nom. */
export function GroupPhoto({ id, title, photo, px }: { id: string; title: string; photo?: string; px: number }) {
  const tone = toneFor(id);
  return (
    <span className="ms-gava" aria-hidden="true" style={{ "--s": `${px}px`, "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" loading="lazy" /> : initials(title)}
    </span>
  );
}
