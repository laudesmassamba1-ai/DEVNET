"use client";

import { useRouter } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { composePost } from "@/lib/ui-events";
import type { UserLite } from "@/lib/types";

export type LiveTotals = { minutes: number; peak: number; messages: number; reactions: number; guests: UserLite[] };

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n > 1 ? more : one}`;

/** Ce que le direct a donné, pour l'hôte. Il peut en faire une publication. */
export function LiveEnd({ title, pin, totals, onClose }: { title: string; pin: string; totals: LiveTotals; onClose: () => void }) {
  const router = useRouter();
  const { minutes, peak, messages, reactions, guests } = totals;
  const facts: [number, string][] = [
    [minutes, minutes > 1 ? "minutes" : "minute"],
    [peak, peak > 1 ? "personnes en même temps" : "personne en même temps"],
    [messages, messages > 1 ? "messages" : "message"],
    [reactions, reactions > 1 ? "réactions" : "réaction"],
  ];

  function publish() {
    const lines = [
      `J'ai fait un direct : ${title}`,
      `${many(minutes, "minute")}, ${many(messages, "message")} dans le chat${guests.length ? `, avec ${guests.map((one) => `@${one.pseudo}`).join(", ")}` : ""}.`,
      pin ? window.location.origin + pin : "",
    ];
    composePost(lines.filter(Boolean).join("\n\n"), (href) => router.replace(href));
  }

  return (
    <div className="lv lv--msg">
      <div className="len">
        <h1 className="disp">Ton direct est terminé</h1>
        <p>{title}</p>
        <dl>
          {facts.map(([value, label]) => (
            <div key={label}>
              <dd>{value}</dd>
              <dt>{label}</dt>
            </div>
          ))}
        </dl>
        {guests.length > 0 ? (
          <p className="len-with">
            {guests.map((one) => <Avatar key={one.id} name={one.prenom} handle={one.pseudo} color={one.avatar_color} src={one.avatar_url} px={34} />)}
            Sur scène avec toi : {guests.map((one) => one.prenom).join(", ")}
          </p>
        ) : null}
        <button type="button" className="lv-cta" onClick={publish}><FxIcon name="send" size={19} /> En parler sur le fil</button>
        <button type="button" className="lv-cta lv-cta--soft" onClick={onClose}>Fermer</button>
      </div>
    </div>
  );
}
