"use client";

import { HouseArt } from "@/components/flamme/HouseArt";
import { Skeleton } from "@/components/Skeleton";
import { FxIcon } from "@/components/flamme/FxIcon";

/** La liste en attente : la forme des lignes, pas une phrase. */
export function ConversationSkeleton() {
  return (
    <div className="dm-wait" role="status">
      <span className="sr-only">Chargement des conversations</span>
      {[64, 48, 72, 56].map((width) => (
        <div key={width} className="row" aria-hidden="true">
          <Skeleton className="dm-wait__av" />
          <span className="mid">
            <Skeleton className="dm-wait__a" />
            <Skeleton className={width > 60 ? "dm-wait__b" : "dm-wait__b dm-wait__b--short"} />
          </span>
        </div>
      ))}
    </div>
  );
}

/** Le fil en attente : des bulles des deux côtés. */
export function ThreadSkeleton() {
  return (
    <div className="dm-wait-thread" role="status">
      <span className="sr-only">Chargement des messages</span>
      {["a", "b me", "c", "d me"].map((name) => (
        <Skeleton key={name} className={`dm-wait__bub ${name}`} />
      ))}
    </div>
  );
}

const EMPTY = {
  search: { art: "canard-detective", title: "Personne sous ce nom", hint: "Essaie un prénom, un pseudo ou un mot du dernier message." },
  unread: { art: "canard-dodo", title: "Tout est lu", hint: "Les nouveaux messages apparaîtront ici." },
  favorites: { art: "coeur-code", title: "Aucun favori", hint: "Ouvre une conversation et touche l'étoile pour la garder ici." },
  all: { art: "canard-coin", title: "Pas encore de discussion", hint: "Écris à quelqu'un que tu suis pour commencer." },
} as const;

export function InboxEmpty({
  reason,
  onNew,
  onAll,
}: {
  reason: keyof typeof EMPTY;
  onNew: () => void;
  onAll: () => void;
}) {
  const { art, title, hint } = EMPTY[reason];
  return (
    <div className="dn-empty" role="status" key={reason}>
      <HouseArt file={art} size={116} />
      <b>{title}</b>
      <p>{hint}</p>
      <div className="dn-empty__act">
        {reason === "all" ? (
          <button type="button" className="btn pri" onClick={onNew}>
            <FxIcon name="edit" size={17} />
            Nouvelle conversation
          </button>
        ) : (
          <button type="button" className="btn soft" onClick={onAll}>Voir toutes les discussions</button>
        )}
      </div>
    </div>
  );
}

/** Le panneau sans conversation ouverte : deux habitants qui se parlent. */
export function WelcomeArt() {
  return (
    <div className="dm-duo" aria-hidden="true">
      <span className="dm-duo__a"><i /><i /></span>
      <span className="dm-duo__b"><i /></span>
      <HouseArt file="canard-coin" size={104} className="dm-duo__left" />
      <HouseArt file="bug-coucou" size={104} className="dm-duo__right" />
    </div>
  );
}
