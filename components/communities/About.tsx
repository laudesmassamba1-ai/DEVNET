"use client";

import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { FlairTag } from "@/components/communities/FlairTag";
import { GuideText } from "@/components/communities/Guides";
import type { CommunityApi } from "@/components/communities/useCommunity";
import { Sheet } from "@/components/Sheet";
import { ROLE_LABEL, VISIBILITY_HELP, VISIBILITY_ICON, VISIBILITY_LABEL } from "@/lib/communities";
import type { CommunityGuide } from "@/lib/types";

const day = (iso: string) => new Date(iso).toLocaleDateString("fr", { day: "numeric", month: "long", year: "numeric" });

/** Ce qu'il faut savoir d'une communauté : à côté du fil, ou dans une feuille sur téléphone. */
export function About({ api, onMembers }: { api: CommunityApi; onMembers: () => void }) {
  const [guide, setGuide] = useState<CommunityGuide | null>(null);
  const { place, parts } = api;
  if (!place) return null;
  return (
    <div className="cm-ab">
      <section>
        <h3>À propos</h3>
        {place.description ? <p>{place.description}</p> : null}
        <ul className="cm-facts">
          <li><FxIcon name={VISIBILITY_ICON[place.visibility]} size={18} /><span><b>{VISIBILITY_LABEL[place.visibility]}</b><small>{VISIBILITY_HELP[place.visibility]}</small></span></li>
          <li><FxIcon name="cal" size={18} /><span>Créée le {day(place.created_at)}</span></li>
          {place.topic ? <li><FxIcon name="hash" size={18} /><span>{place.topic}</span></li> : null}
        </ul>
        <button type="button" className="ev-b" onClick={onMembers}>Voir les {place.member_count} membres</button>
      </section>
      {parts.rules.length > 0 ? (
        <section>
          <h3>Règles</h3>
          <ol className="cm-rules">
            {parts.rules.map((rule) => <li key={rule.id}>{rule.body ? <details><summary>{rule.title}<FxIcon name="chev" size={17} /></summary><p>{rule.body}</p></details> : <span>{rule.title}</span>}</li>)}
          </ol>
        </section>
      ) : null}
      {parts.guides.length > 0 ? (
        <section>
          <h3>Guides</h3>
          <ul className="cm-guides">{parts.guides.map((one) => <li key={one.id}><button type="button" onClick={() => setGuide(one)}><FxIcon name="book" size={18} /><span>{one.title}</span><FxIcon name="chev" size={17} /></button></li>)}</ul>
        </section>
      ) : null}
      {parts.team.length > 0 ? (
        <section>
          <h3>Équipe</h3>
          <ul className="sec-l">
            {parts.team.map((one) => (
              <li key={one.user_id}>
                <Avatar name={one.user?.prenom} handle={one.user?.pseudo} src={one.user?.avatar_url} color={one.user?.avatar_color} px={38} />
                <span>{one.user ? <Link href={`/u/${one.user.pseudo}`}><b>{one.user.prenom}</b></Link> : <b>Compte supprimé</b>}<small>{ROLE_LABEL[one.role]}</small></span>
                {one.flair ? <FlairTag flair={one.flair} /> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {guide ? <Sheet open stacked onClose={() => setGuide(null)} title={guide.title}><GuideText body={guide.body} /><p className="lvs-note">Mis à jour le {day(guide.updated_at)}</p></Sheet> : null}
    </div>
  );
}
