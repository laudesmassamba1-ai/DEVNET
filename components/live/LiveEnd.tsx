"use client";

import { useRouter } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { FxIcon } from "@/components/flamme/FxIcon";
import { composePost } from "@/lib/ui-events";
import type { LiveTotals } from "@/lib/live-host";

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n > 1 ? more : one}`;

/** Ce que le direct a donné, pour l'hôte. Il peut en faire une publication. */
export function LiveEnd({ title, pin, totals, onClose }: { title: string; pin: string; totals: LiveTotals; onClose: () => void }) {
  const router = useRouter();
  const { minutes, peak, messages, reactions, guests, rounds, answers, questions, curve } = totals;
  const facts: [number, string][] = [
    [minutes, minutes > 1 ? "minutes" : "minute"],
    [peak, peak > 1 ? "personnes en même temps" : "personne en même temps"],
    [messages, messages > 1 ? "messages" : "message"],
    [reactions, reactions > 1 ? "réactions" : "réaction"],
    ...(rounds > 0 ? ([[answers, `${answers > 1 ? "réponses" : "réponse"} en ${many(rounds, "manche")}`]] as [number, string][]) : []),
    ...(questions > 0 ? ([[questions, questions > 1 ? "questions prises à l'écran" : "question prise à l'écran"]] as [number, string][]) : []),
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
        <Curve curve={curve} minutes={minutes} />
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

/** Combien de monde, du début à la fin. Le plus haut porte son nombre. */
function Curve({ curve, minutes }: { curve: [number, number][]; minutes: number }) {
  const top = Math.max(0, ...curve.map(([, n]) => n));
  if (curve.length < 4 || top === 0) return null;
  const [w, h, pad] = [320, 92, 18];
  const last = curve.at(-1)![0] || 1;
  const points = curve.map(([at, n]) => [(at / last) * w, h - 4 - (n / top) * (h - pad - 8)] as const);
  const line = points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const [px, py] = points[curve.findIndex(([, n]) => n === top)];
  return (
    <figure className="len-curve" role="img" aria-label={`Audience du direct : jusqu'à ${top} en même temps, à ${Math.round((px / w) * last)} minutes`}>
      <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <path d={line} pathLength="1" />
        <circle cx={px} cy={py} r="5" />
        <text x={Math.min(w - 14, Math.max(8, px))} y={Math.max(12, py - 11)} textAnchor="middle">{top}</text>
      </svg>
      <p><span>Début</span><span>{many(minutes, "minute")}</span></p>
    </figure>
  );
}
