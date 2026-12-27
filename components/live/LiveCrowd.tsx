"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxFollow } from "@/components/flamme/FxFollow";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Sheet } from "@/components/Sheet";
import { RoomRules } from "@/components/live/RoomRules";
import type { LiveFeed } from "@/lib/live-feed";
import { roundsWork } from "@/lib/live-pulse";
import { fetchAudience, MAX_GUESTS } from "@/lib/live-guests";
import type { LiveGuestWithUser, UserLite } from "@/lib/types";

export type CrowdActions = {
  invite: (user: UserLite) => void;
  accept: (guest: LiveGuestWithUser) => void;
  drop: (guest: LiveGuestWithUser) => void;
  hush: (guest: LiveGuestWithUser) => void;
};

function Person({ user, note, still, children }: { user: UserLite | null; note?: string; /** L'hôte reste dans sa salle. */ still: boolean; children?: React.ReactNode }) {
  const face = (
    <>
        <Avatar name={user?.prenom} handle={user?.pseudo} color={user?.avatar_color} src={user?.avatar_url} px={46} ring />
        <span>
          <b>{user?.prenom ?? "Compte supprimé"}</b>
          <small>{note ?? (user ? `@${user.pseudo}` : "")}</small>
        </span>
    </>
  );
  return (
    <li>
      {still || !user ? <span className="lcr-who">{face}</span> : <Link href={`/u/${user.pseudo}`} className="lcr-who">{face}</Link>}
      {children}
    </li>
  );
}

/** Qui est là : à l'antenne, qui attend, qui regarde. L'hôte y mène la scène. */
export function LiveCrowd({ feed, hostId, me, guests, act, onProblem, onClose }: {
  feed: LiveFeed;
  hostId: string;
  me: string | null;
  guests: LiveGuestWithUser[];
  /** Absent : on regarde la liste sans la diriger. */
  act: CrowdActions | null;
  onProblem: (text: string) => void;
  onClose: () => void;
}) {
  const { liveId } = feed;
  const [audience, setAudience] = useState<UserLite[] | null>(null);
  useEffect(() => {
    let alive = true;
    const read = () => void fetchAudience(liveId, hostId).then((rows) => alive && setAudience(rows));
    read();
    const timer = setInterval(read, 6000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [liveId, hostId]);

  const on = guests.filter((guest) => guest.state === "scene");
  const asking = guests.filter((guest) => guest.state === "demande");
  const called = new Set(guests.filter((guest) => guest.state === "invite" || guest.state === "accord").map((guest) => guest.user_id));
  const watching = (audience ?? []).filter((user) => !on.some((guest) => guest.user_id === user.id) && !asking.some((guest) => guest.user_id === user.id));
  const full = on.length + called.size >= MAX_GUESTS;

  return (
    <Sheet open onClose={onClose} title="Dans la salle">
      <div className="lcr">
        {act && asking.length > 0 ? (
          <section>
            <h3>Demandent à monter</h3>
            <ul>
              {asking.map((guest) => (
                <Person still={Boolean(act)} key={guest.user_id} user={guest.user} note={guest.cam_on ? "Avec sa caméra" : "Voix seule"}>
                  <button type="button" className="lcr-no" aria-label={`Refuser ${guest.user?.prenom ?? ""}`} onClick={() => act.drop(guest)}><FxIcon name="x" size={19} /></button>
                  <button type="button" className="lcr-go" disabled={full} onClick={() => act.accept(guest)}>Accepter</button>
                </Person>
              ))}
            </ul>
          </section>
        ) : null}
        {on.length > 0 ? (
          <section>
            <h3>À l&apos;antenne</h3>
            <ul>
              {on.map((guest) => (
                <Person still={Boolean(act)} key={guest.user_id} user={guest.user} note={guest.hushed ? "Micro coupé par l'hôte" : guest.mic_on ? "Micro ouvert" : "Micro coupé"}>
                  {act ? (
                    <>
                      <button type="button" className="lcr-no" aria-pressed={guest.hushed} aria-label={guest.hushed ? `Rendre le micro à ${guest.user?.prenom ?? ""}` : `Couper le micro de ${guest.user?.prenom ?? ""}`} onClick={() => act.hush(guest)}>
                        <FxIcon name={guest.hushed ? "micoff" : "mic"} size={19} />
                      </button>
                      <button type="button" className="lcr-go lcr-go--soft" onClick={() => act.drop(guest)}>Faire descendre</button>
                    </>
                  ) : guest.user && guest.user_id !== me ? (
                    <FxFollow me={me} targetId={guest.user_id} pseudo={guest.user.pseudo} />
                  ) : null}
                </Person>
              ))}
            </ul>
          </section>
        ) : null}
        <section>
          <h3>Regardent</h3>
          {audience && watching.length === 0 ? <p className="lcr-none">{act ? "Personne pour l'instant. Partage ton direct à un ami." : "Personne d'autre pour l'instant."}</p> : null}
          <ul>
            {watching.map((user) => (
              <Person still={Boolean(act)} key={user.id} user={user}>
                {act ? (
                  <button type="button" className="lcr-go" disabled={full || called.has(user.id)} onClick={() => act.invite(user)}>
                    {called.has(user.id) ? "Invité" : "Inviter"}
                  </button>
                ) : user.id !== me ? (
                  <FxFollow me={me} targetId={user.id} pseudo={user.pseudo} />
                ) : null}
              </Person>
            ))}
          </ul>
        </section>
        {act && roundsWork() ? <RoomRules feed={feed} onProblem={onProblem} /> : null}
        {act && full ? <p className="lcr-none">La scène a {MAX_GUESTS} places. Fais descendre quelqu&apos;un pour en inviter un autre.</p> : null}
      </div>
    </Sheet>
  );
}
