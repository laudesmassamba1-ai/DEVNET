"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { highlight, normalizeLang, toLines } from "@/lib/highlight";
import { CodeViewer } from "@/components/CodeViewer";
import { Icon } from "@/components/Icon";
import { Kbd } from "@/components/ui/Kbd";
import { useToast } from "@/components/Toast";
import { EXECUTABLE_LANGUAGES, runtimeFor } from "@/lib/execution/runtime";
import { IDLE, runFile, type RunOutcome } from "@/lib/execution/runner";

/* Trente lignes avant de proposer de dérouler : un bloc de code doit se
   lire d'un trait, pas se deviner derrière un pli à la douzième ligne. */
const COLLAPSE_AFTER = 30;

/**
 * Bloc de code.
 *
 * Deux variantes, mêmes jetons :
 *
 * - `paper`   — code posé sur la page, fond clair. La signature DevNet.
 * - `terminal` — fond encre, pour isoler fortement le code (fiche projet,
 *               extrait long).
 *
 * La variante ne change que des variables CSS : la coloration est calculée
 * une seule fois, et passer de l'une à l'autre ne reclasse rien.
 *
 * Les longues publications restent courtes dans le fil : le lecteur choisit
 * d'ouvrir la suite. Les numéros restent alignés quand l'extrait est déplié.
 */
/** Ce qui distingue deux blocs du même langage : son premier mot visible. */
function firstLine(code: string): string {
  const l = (code || "").split("\n").find((x) => x.trim().length > 0) || "";
  return l.trim().replace(/\s+/g, " ").slice(0, 32);
}

export function CodeBlock({
  code,
  lang,
  variant = "paper",
  filename,
  label,
  lineNumbers = true,
  maxHeight,
  copyable = true,
  onOutput,
  /** Affiche la console et Exécuter (langages exécutables seulement). */
  executable = false,
}: {
  code: string;
  lang?: string | null;
  /**
   * Nom de la zone défilante, quand le langage et le fichier ne suffisent
   * pas à la distinguer des autres blocs de la page.
   */
  label?: string;
  /** `paper` = encre sur papier · `terminal` = fond encre. */
  variant?: "paper" | "terminal";
  filename?: string;
  lineNumbers?: boolean;
  /** Hauteur max en px avant défilement. */
  maxHeight?: number;
  copyable?: boolean;
  /** Sortie brute de la dernière exécution, pour une pièce jointe. */
  onOutput?: (text: string) => void;
  executable?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  /* La vue complète : tout le code, défilable dans les deux sens. */
  const [viewer, setViewer] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [more, setMore] = useState(false);
  const toast = useToast();
  const [run, setRun] = useState<RunOutcome>(IDLE);
  const controllerRef = useRef<AbortController | null>(null);

  const canRun =
    executable &&
    EXECUTABLE_LANGUAGES.some((l) => l.toLowerCase() === (lang ?? "").toLowerCase());
  const running = run.status === "running" || run.status === "loading";

  const stop = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  const execute = useCallback(() => {
    if (running || !canRun) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    const spec = runtimeFor(lang ?? "");
    const file = `${spec?.entry ?? "main.txt"}`;
    setRun({ ...IDLE, status: "running" });
    void runFile(file, code, setRun, undefined, undefined, controller.signal)
      .then((outcome) => {
        if (controller.signal.aborted) return;
        setRun(outcome);
        /* La sortie est transmise telle quelle : un composeur qui veut
           publier « ce que la console a rendu » doit recevoir ce texte,
           pas une promesse de le rejouer plus tard. */
        onOutput?.(outcome.output ?? "");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRun({ ...IDLE, status: "done", ok: false, error: "Le moteur n'a pas répondu." });
        }
      });
  }, [canRun, code, lang, running]);

  /* Le code long défile horizontalement : sans indice, la dernière
   colonne se coupe net au bord et le texte semble tronqué. Une
   mesure continue dit s'il reste du contenu à droite ; le voile
   CSS ne s'affiche qu'alors, et s'efface au bout du défilement. */
useEffect(() => {
  const el = scrollRef.current;
  if (!el) return;
  const measure = () =>
    setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 1);
  measure();
  const resize = new ResizeObserver(measure);
  resize.observe(el);
  const mutation = new MutationObserver(measure);
  mutation.observe(el, { childList: true, subtree: true, characterData: true });
  el.addEventListener("scroll", measure, { passive: true });
  window.addEventListener("resize", measure);
  return () => {
    resize.disconnect();
    mutation.disconnect();
    el.removeEventListener("scroll", measure);
    window.removeEventListener("resize", measure);
  };
}, []);
useEffect(() => () => controllerRef.current?.abort(), []);

  const key = normalizeLang(lang);
  // L'étiquette dit le langage **écrit**, pas la grammaire de coloration :
  // un extrait CSS ou JSON est surligné comme du texte, mais annoncer
  // « text » à l'écran serait faux et ne renseigne personne.
  const languageLabel = (lang ?? "").trim() || key;
  const lines = useMemo(() => toLines(highlight(code, key)), [code, key]);
  /* Le bloc se parcourt au lieu de se plier : la molette de la souris
     doit trouver du code à défiler, pas un mur de trente lignes. */
  const truncated = lines.length > COLLAPSE_AFTER || more;

  const openViewer = useCallback(
    (event: React.MouseEvent) => {
      // Un clic dans le code ne doit pas remonter à la carte de
      // publication, qui l'entendrait comme « ouvrir ce post ».
      event.stopPropagation();
      if (!truncated) return;
      // Les boutons du bandeau (tout déplier, copier) ont leur propre geste.
      if ((event.target as HTMLElement).closest("button, a")) return;
      // Du texte sélectionné, c'est une prise, pas une demande d'écran.
      if (window.getSelection?.()?.toString()) return;
      setViewer(true);
    },
    [truncated],
  );

  const copy = useCallback(() => {
    if (!navigator.clipboard?.writeText) {
      toast("Copie indisponible dans ce navigateur", "err");
      return;
    }

    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      toast("Code copié dans le presse-papiers");
      setTimeout(() => setCopied(false), 1600);
    }).catch(() => {
      toast("Copie impossible", "err");
    });
  }, [code, toast]);

  const dark = variant === "terminal";
  /* L'en-tête du cadre se pose sur une surface teintée, plus claire que la
     page en thème clair : l'étiquette y perdait un point de contraste et
     tombait sous l'exigence AA. Elle prend l'encre pleine. */
  const headText = dark ? "text-chalk/70" : "text-chalk-2";

  return (
    <>
    <figure
      data-code-variant={variant}
      /* Au-dessus du masque-lien de la carte : sinon le clic sur le code
         ouvrait la publication, et le code paraissait tronqué sans recours. */
      onClick={openViewer}
      className="relative z-1 mb-1 overflow-hidden rounded-(--radius-card) border
        border-line-3 bg-(--color-code-bg)"
    >
      <figcaption
        className="flex min-h-(--h-tap) flex-wrap items-center gap-2 border-b
          border-line-3 bg-surface-3 px-3"
      >
        {filename && (
          <span className="truncate font-mono text-12 text-chalk-2">
            {filename}
          </span>
        )}
        <span className={`label-micro ${headText}`}>{languageLabel}</span>

        <span className="ml-auto flex items-center gap-1">
          
          {truncated && (
            <button
              type="button"
              onClick={() => setViewer(true)}
              aria-label="Voir tout le code"
              title="Voir tout le code"
              className="inline-flex min-h-(--h-tap) items-center gap-1 border-(--bw-thin)
                border-transparent px-1.5 text-chalk-2 transition-colors
                hover:border-line-3 hover:text-chalk"
            >
              <Icon name="expand" size={11} strokeWidth={2} />
              <span className="label-micro text-12">Tout</span>
            </button>
          )}
          {copyable && (
            <button
              type="button"
              onClick={copy}
              aria-label={copied ? "Copié" : "Copier le code"}
              /* Le libellé se lit sur le panneau de code, pas sur la page :
                 sur fond encre il prend l'encre du terminal, non l'encre
                 basse mesurée pour le papier — il tombait à 1,05:1. */
              className={`inline-flex min-h-(--h-tap) items-center gap-1
                border-(--bw-thin) px-1.5
                transition-[color,border-color,background-color]
                duration-(--d-fast) ease-(--ease-continuous)
                active:translate-y-px
            ${copied
              ? "border-ok text-ok"
              : dark
                ? `border-line-2/30 ${headText} hover:border-signal hover:text-signal`
                : "border-line-2 text-chalk-2 hover:border-line-3 hover:text-chalk"}`}
          >
          {/* L'icône est remplacée, pas agrandie : une icône qui
              grossit parle de taille, pas de l'action accomplie. */}
        {copied
          ? <Icon name="check" size={11} strokeWidth={2.6} />
          : <Icon name="copy" size={11} />}
              <span className="label-micro text-12">
                {copied ? "Copié" : "Copier"}
              </span>
            </button>
          )}
        </span>
      </figcaption>

      {/* Barre d'exécution : le même état que la console, en une ligne —
         le temps mesuré et le résultat, pas une promesse. Elle se lit
         sans ouvrir le volet de droite. */}
      {canRun && (
        <div className="da-runbar">
          <button
            type="button"
            onClick={execute}
            disabled={running}
            className="da-runbar__btn"
          >
            <Icon name="play" size={12} strokeWidth={2} />
            {running ? "Exécution…" : "Exécuter"}
          </button>
          <span
            className={`da-runbar__stat ${
              run.status === "done" ? (run.ok ? "da-runbar__stat--ok" : "da-runbar__stat--ko") : ""
            }`}
          >
            {run.status === "done"
              ? `${Math.max(run.durationMs, 1)} ms · ${run.ok ? "passé" : "échoué"}`
              : run.status === "running"
                ? "en cours…"
                : "pas encore exécuté"}
          </span>
        </div>
      )}

      {/* Vue split (charte) : code à gauche, console à droite. La console
          n'existe que pour les langages exécutables ; sinon le bloc
          reste exactement ce qu'il était — pleine largeur. */}
      <div className={canRun ? "da-codegrid" : undefined}>
      <div
        className={(canRun ? "da-codegrid__code " : "") + "da-code-scroll overflow-auto" + (more ? " da-code-scroll--more" : "") + (truncated ? " cursor-zoom-in" : "")}
          ref={scrollRef}
        onClick={openViewer}
        onWheel={(event) => {
          /* Souris : sur un code plus large que la zone, la molette
             verticale le parcourt à l'horizontale — sans quoi elle
             faisait glisser la page et le code semblait mort. Dès qu'il
             existe du défilement vertical, la molette lui revient. */
          const el = event.currentTarget;
          if (event.shiftKey || event.deltaX !== 0) return;
          if (el.scrollHeight - el.clientHeight > 1) return;
          if (el.scrollWidth - el.clientWidth <= 1) return;
          el.scrollLeft += event.deltaY;
          event.preventDefault();
        }}
        tabIndex={0}
        role="region"
        /* La zone défilante doit un nom UNIQUE : deux blocs `role="region"`
           au même libellé ne sont plus deux endroits distincts pour un
           lecteur d'écran, qui ne peut pas les nommer l'un par rapport à
           l'autre. `filename` existe déjà comme prop — c'est exactement ce
           qui différencie deux blocs de même langage. */
        aria-label={
          label
            ? `${label} — code ${lang ?? "source"}`
            : filename
              ? `Code ${lang ?? "source"} — ${filename}`
              : /* Sans nom de fichier ni libellé fourni par l'appelant, deux
         blocs du même langage porteraient le même nom. Les extraits d'une
         publication, eux, n'ont pas de fichier : on les distingue par leur
         première ligne, qui est ce que l'utilisateur voit réellement. */
              lang
                ? `Code ${lang} — ${firstLine(code)}`
                : `Code source — ${firstLine(code)}`
        }
        style={maxHeight ? { maxHeight } : undefined}
      >
        <pre
          className="m-0 px-3.5 py-3 font-mono text-(--text-code)
            leading-(--lh-code)"
          style={{ color: "var(--color-code-plain)" }}
        >
          <code>
            {lines.map((tks, n) => (
              <span
                key={n}
                className="block"
              >
                {lineNumbers && (
                  <span className="code-line-no mr-3 inline-block w-[1.6em] text-right">
                    {n + 1}
                  </span>
                )}
                {tks.length === 0
                  ? " "
                  : tks.map((t, j) => (
                      <span key={j} className={`tok-${t.type}`}>
                        {t.value}
                      </span>
                    ))}
              </span>
            ))}
          </code>
        </pre>
      </div>

      {canRun && (
        <div
          className="da-codegrid__console"
          role="log"
          aria-live="polite"
          aria-label="Sortie de l'exécution"
          tabIndex={0}
        >
          <p className="da-console__head label-micro">Sortie console</p>
          <div className="da-console__body font-mono text-(--text-code)">
            <p className="da-console__line">&gt; console initialisée…</p>
            {run.status !== "idle" && (
              <p className="da-console__line">&gt; exécution de {filename ?? "main"} ({languageLabel})…</p>
            )}
            {run.output
              .split("\n")
              .filter((l) => l.length > 0)
              .slice(0, 40)
              .map((line, n) => (
                <p key={n} className={run.ok || run.status === "running" ? "da-console__line" : "da-console__line da-console__err"}>
                  {line}
                </p>
              ))}
            {run.error && <p className="da-console__line da-console__err">{run.error}</p>}
            {run.status === "done" && (
              <p className={run.ok ? "da-console__line da-console__ok" : "da-console__line da-console__err"}>
                &gt; Processus terminé avec code de sortie {run.ok ? "0" : "1"} ({Math.max(run.durationMs, 1)} ms)
              </p>
            )}
            <p className="da-console__line" aria-hidden="true">&gt; _</p>
          </div>
        </div>
      )}
      </div>
    </figure>

    {/* Le code entier, hors du fil : deux défilements, rien de coupé. */}
    <CodeViewer
      open={viewer}
      onClose={() => setViewer(false)}
      code={code}
      lang={lang}
      filename={filename}
    />
    </>
  );
}