import mark from "@/lib/brand-mark.json";
import { FINAL, SUBJECTS, type Certificate } from "@/lib/cours/examens/regles";

const WHEN = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Brazzaville" });

/** Une suite de nombres entre 0 et 1, toujours la même pour un même code. */
function seeded(code: string) {
  let h = 2166136261;
  for (const c of code) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** Une boucle fermée dont les pétales dépendent du code du diplôme. */
function petal(cx: number, cy: number, r: number, a: number, k: number, turn: number, b: number, j: number): string {
  const points = Array.from({ length: 241 }, (_, i) => {
    const t = (i / 240) * Math.PI * 2;
    const d = r + a * Math.sin(k * t + turn) + b * Math.cos(j * t - turn);
    return `${(cx + d * Math.cos(t)).toFixed(1)} ${(cy + d * Math.sin(t)).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
}

/** Un nom long passe sur deux lignes plutôt que de rapetisser. */
function linesOf(name: string): string[] {
  if (name.length <= 17 || !name.includes(" ")) return [name];
  const words = name.split(" ");
  let best = [name];
  for (let i = 1; i < words.length; i += 1) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    if (Math.max(...pair.map((one) => one.length)) < Math.max(...best.map((one) => one.length))) best = pair;
  }
  return best;
}

/**
 * Le certificat, en format A4 couché. Le motif de gauche est tiré du code :
 * deux personnes n'ont jamais le même tracé. Il se dessine à l'ouverture.
 */
export function Diplome({ certificate, host }: { certificate: Certificate; host: string }) {
  const { code, exam, name, score, issued_at, demo } = certificate;
  const final = exam === FINAL;
  const next = seeded(code);
  const k = 5 + Math.floor(next() * 6);
  const j = 2 + Math.floor(next() * 4);
  const turn = next() * Math.PI * 2;
  const rings = Array.from({ length: 13 }, (_, i) => petal(210, 396, 34 + i * 11.500, 5 + i * 1.4, k, turn + i * (0.07 + next() * 0.02), 3 + i * 0.9, j));
  const lines = linesOf(name);
  const size = Math.min(72, 600 / (Math.max(...lines.map((one) => one.length)) * 0.72));
  const top = 300 - (lines.length - 1) * size * 0.5;
  const after = top + (lines.length - 1) * size * 1.02 + 62;
  const what = final
    ? ["a réussi les 180 exercices corrigés, les six examens de mois", `et l’examen final du parcours, avec ${score} % de bonnes réponses.`]
    : [`a réussi les 30 exercices corrigés du mois ${exam}`, `et son examen, avec ${score} % de bonnes réponses.`];
  const label = `${final ? "Diplôme" : `Certificat du mois ${exam}`} DevNet, ${SUBJECTS[exam]}, délivré à ${name} le ${WHEN.format(new Date(issued_at))}, code ${code}${demo ? ", démonstration sans valeur" : ""}`;

  return (
    <svg className="diplome" data-final={final || undefined} style={final ? undefined : ({ "--fond": `var(--av-${exam})`, "--sur": `var(--av-${exam}-fg)` } as React.CSSProperties)} viewBox="0 0 1120 792" role="img" aria-label={label}>
      <rect className="diplome__page" width="1120" height="792" />
      <rect className="diplome__bande" width="420" height="792" />
      <g className="diplome__motif" fill="none">
        {rings.map((d, i) => (
          <path key={i} d={d} pathLength={1} style={{ "--i": i, ...(final ? { stroke: `var(--av-${(i % 6) + 1})` } : {}) } as React.CSSProperties} />
        ))}
      </g>
      <g transform="translate(40 40) scale(.5)" className="diplome__sur" fillRule="evenodd"><path d={mark.body} /></g>
      <text x="98" y="76" className="disp diplome__sur" fontSize="30" fontWeight="800">devnet</text>
      <text x="40" y="722" className="disp diplome__sur" fontSize="26" fontWeight="800">{final ? "180 jours" : `Mois ${exam} sur 6`}</text>
      <text x="40" y="748" className="diplome__sur" fontSize="16">Parcours Shift180</text>

      <g className="diplome__texte">
        <text x="480" y="92" className="disp" fontSize="40" fontWeight="800">{final ? "Diplôme" : "Certificat"}</text>
        <text x="480" y="124" fontSize="19">{SUBJECTS[exam]}</text>
        <text x="480" y={top - size * 0.9 - 18} fontSize="19">DevNet certifie que</text>
        {lines.map((line, i) => (
          <text key={line} x="478" y={top + i * size * 1.02} className="disp" fontSize={size} fontWeight="800">{line}</text>
        ))}
        {what.map((line, i) => <text key={line} x="480" y={after + i * 28} fontSize="19">{line}</text>)}
        <text x="480" y="610" fontSize="16" className="diplome__doux">Délivré le</text>
        <text x="480" y="636" fontSize="20" fontWeight="700">{WHEN.format(new Date(issued_at))}</text>
        <text x="740" y="610" fontSize="16" className="diplome__doux">Code</text>
        <text x="740" y="636" fontSize="20" fontWeight="700">{code}</text>
        <text x="480" y="716" fontSize="16">{demo ? "Démonstration : ce certificat n’a aucune valeur." : `À vérifier sur ${host}/diplome/${code}`}</text>
        <text x="480" y="742" fontSize="15" className="diplome__doux">Certification délivrée par DevNet. Ce n’est pas un diplôme d’État.</text>
      </g>
    </svg>
  );
}
