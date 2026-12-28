"use client";

import Link from "next/link";
import { useState } from "react";
import { Swap } from "@/components/flamme/Swap";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Icon, asIconName } from "@/components/Icon";
import { Skeleton } from "@/components/Skeleton";
import { RemoteImage } from "@/components/RemoteImage";
import { toneFor } from "@/lib/ui/tone";

/**
 * Un lieu — salon ou communauté — en aplat de sa couleur, son icône en grand
 * dans l'angle. La couleur vient de son identifiant : c'est la même dans la
 * colonne de gauche, sur l'avatar et ici.
 */
export function SpaceCard({
  seed,
  icon,
  name,
  description,
  members,
  label,
  href,
  onJoin,
  joinLabel = "Rejoindre",
  photo,
}: {
  seed: string;
  icon: string | null | undefined;
  name: string;
  description?: string | null;
  members: number;
  /** Ce qui qualifie le lieu : « Privé », « Data & IA ». */
  label?: string | null;
  /** Le lieu s'ouvre : on en est membre. */
  href?: string;
  /** Sinon, on peut le rejoindre. */
  onJoin?: () => void | Promise<void>;
  /** « Voir » quand la porte est derrière la page. */
  joinLabel?: string;
  /** La photo du lieu, à la place de son icône. */
  photo?: string;
}) {
  const [busy, setBusy] = useState(false);
  const tone = toneFor(seed);
  const style = { "--bgc": tone.bg, "--fgc": tone.fg } as React.CSSProperties;
  const body = (
    <>
      {photo ? <RemoteImage className="sp-pic" src={photo} alt="" loading="lazy" /> : <span className="sp-art" aria-hidden="true"><Icon name={asIconName(icon, "groups")} size={104} /></span>}
      {label ? <span className="sp-tag">{label}</span> : null}
      <b>{name}</b>
      {description ? <span className="sp-desc">{description}</span> : null}
    </>
  );
  const count = `${members} membre${members > 1 ? "s" : ""}`;

  if (href) {
    return (
      <Link href={href} className="sp" style={style}>
        {body}
        <span className="sp-foot">
          <span>{count}</span>
          <span className="sp-go"><FxIcon name="back" size={18} /></span>
        </span>
      </Link>
    );
  }
  return (
    <div className="sp" style={style}>
      {body}
      <span className="sp-foot">
        <span>{count}</span>
        <button
          type="button"
          disabled={busy}
          aria-label={`${joinLabel} ${name}`}
          onClick={() => {
            setBusy(true);
            void Promise.resolve(onJoin?.()).finally(() => setBusy(false));
          }}
        >
          <FxIcon name={busy ? "check" : "plus"} size={16} />
          <Swap>{busy && joinLabel === "Rejoindre" ? "Rejoint" : joinLabel}</Swap>
        </button>
      </span>
    </div>
  );
}

export function SpaceSkeleton({ label }: { label: string }) {
  return (
    <div className="sp-grid sp-wait" role="status">
      <span className="sr-only">{label}</span>
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="sp-wait__one" />)}
    </div>
  );
}
