import type { Check, Line } from "@/lib/cours/play";

/** Une coche ou une croix qui se trace : l'état se lit aussi sans la couleur. */
export function Verdict({ ok }: { ok: boolean }) {
  return (
    <svg className="s18-verdict" data-ok={ok} viewBox="0 0 26 26" width="26" height="26" fill="none" aria-hidden="true">
      <circle cx="13" cy="13" r="11.500" pathLength={1} />
      <path d={ok ? "m8 13.500 3.500 3.500 6.500-7.500" : "m9 9 8 8M17 9l-8 8"} pathLength={1} />
    </svg>
  );
}

/** Chaque vérification : réussie ou non, et pourquoi. */
export function Results({ results }: { results: Check[] }) {
  return (
    <ol className="s18-checks">
      {results.map((one, i) => (
        <li key={`${one.nom}-${one.ok}`} style={{ "--i": Math.min(i, 6) } as React.CSSProperties}>
          <Verdict ok={one.ok} />
          <span>
            <span className="sr-only">{one.ok ? "Réussi : " : "À revoir : "}</span>
            {one.nom}
            {!one.ok && one.dit ? <small>{one.dit}</small> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Console({ lines, empty }: { lines: Line[]; empty?: string }) {
  if (!lines.length && !empty) return null;
  return (
    <ol className="s18-console" aria-label="Console">
      {lines.length ? lines.map((line, i) => <li key={i} data-kind={line.kind}>{line.text}</li>) : <li>{empty}</li>}
    </ol>
  );
}
