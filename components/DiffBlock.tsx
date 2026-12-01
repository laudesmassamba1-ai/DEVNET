"use client";

/**
 * Rendu d'un patch au format unifié.
 *
 * Le diff n'est pas décoré : chaque ligne garde son signe, et le signe
 * porte la couleur. Trois cas, et trois seulement.
 *
 * - `+` en vert d'ajout, fond lavé à 9 % ;
 * - `-` en rouge de retrait, même lavis ;
 * - le reste en encre ordinaire.
 *
 * L'en-tête `diff --git` et la ligne `@@ … @@` sont traitées comme ce
 * qu'elles sont : de la métadonnée, donc grisée et hors du comptage.
 *
 * Le texte vient de la base, collé par l'auteur — il n'est jamais
 * inventé. Une publication sans patch ne dessine rien.
 */
export function DiffBlock({ patch, max = 200 }: { patch: string; max?: number }) {
  const lines = patch.replace(/\r\n/g, "\n").split("\n");
  if (lines.length === 0) return null;

  const shown = lines.slice(0, max);
  const hidden = lines.length - shown.length;
  let added = 0;
  let removed = 0;
  for (const l of lines) {
    if (l.startsWith("+") && !l.startsWith("+++")) added++;
    else if (l.startsWith("-") && !l.startsWith("---")) removed++;
  }

  return (
    <figure className="da-diff-fig">
      <figcaption className="da-diff__head">
        <span className="da-diff__stat da-diff__stat--add">+{added}</span>
        <span className="da-diff__stat da-diff__stat--del">−{removed}</span>
        <span className="da-diff__meta">
          {hidden > 0 ? `${lines.length} lignes, ${max} affichées` : `${lines.length} lignes`}
        </span>
      </figcaption>
      <pre className="da-diff">
        {shown.map((line, i) => {
          const kind = line.startsWith("+") && !line.startsWith("+++")
            ? "add"
            : line.startsWith("-") && !line.startsWith("---")
              ? "del"
              : line.startsWith("@@") || line.startsWith("diff ") || line.startsWith("index ")
                ? "hunk"
                : "ctx";
          return (
            <code key={i} className={`da-diff__row da-diff__row--${kind}`}>
              {line || " "}
            </code>
          );
        })}
        {hidden > 0 && (
          <code className="da-diff__row da-diff__row--hunk">
            … {hidden} lignes non affichées
          </code>
        )}
      </pre>
    </figure>
  );
}

/**
 * Sortie de console recopiée depuis une exécution réelle.
 *
 * Elle se lit comme un terminal : fond d'encre, texte non coloré,
 * aucune syntaxe — ce n'est pas du code, c'est ce que la machine a dit.
 */
export function OutputBlock({ output }: { output: string }) {
  const lines = output.replace(/\r\n/g, "\n").split("\n");
  return (
    <figure className="da-out">
      <figcaption className="da-out__head">
        {/* Le prompt d'un shell, en ASCII : le chevron décoratif tombe
            dans la plage que la garde DA compte comme emoji, et un
            compteur ne se relève pas pour un glyphe de style. */}
        <span className="da-out__prompt" aria-hidden="true">
          $
        </span>
        Sortie
      </figcaption>
      <pre className="da-out__body">
        {lines.slice(0, 80).map((l, i) => (
          <code key={i}>{l || " "}</code>
        ))}
        {lines.length > 80 && (
          <code className="da-out__more">… {lines.length - 80} lignes de plus</code>
        )}
      </pre>
    </figure>
  );
}
