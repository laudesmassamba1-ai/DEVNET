"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import type { EditorProps, OnMount } from "@monaco-editor/react";

import { CodeEditor } from "@/components/CodeEditor";
import { Icon } from "@/components/Icon";
import { LoadingLogo } from "./LoadingLogo";
import { useToast } from "@/components/Toast";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import {
  DEVNET_THEME,
  DEVNET_THEME_NAME,
  buildMonacoTheme,
  hasIntelliSense,
  monacoLanguage,
  readCodePalette,
} from "@/lib/editor/monaco-lang";
import { THEME_EVENT } from "@/lib/theme";

/**
 * L'éditeur Monaco — le moteur de VSCode dans DevNet.
 *
 * ## Ce que ça donne, et pourquoi ce n'est pas une coquetterie
 *
 * Monaco **est** l'éditeur de VSCode, extrait en bibliothèque. Le brancher
 * fait tomber d'un coup tout ce qu'un éditeur maison met des semaines à
 * imiter : sélections multiples (`Alt+clic`, `Ctrl+D`), recherche-remplacement
 * (`Ctrl+F` / `Ctrl+H`), palette de commandes (`F1`), pliage de blocs,
 * minimap, appariement et **colorisation** des paires de parenthèses,
 * indentation automatique, déplacer/dupliquer une ligne, commenter
 * (`Ctrl+/`), aller à la ligne (`Ctrl+G`), et surtout — pour JavaScript,
 * TypeScript, JSON, HTML et CSS — de **vraies** erreurs de compilation, du
 * survol de types et de la complétion, servis par un worker embarqué.
 *
 * ## Le prix
 *
 * Monaco pèse plusieurs mégaoctets. On ne l'embarque donc **pas** dans le
 * bundle : `@monaco-editor/react` le charge depuis un CDN (jsDelivr), une
 * fois, puis le navigateur le met en cache. C'est le même choix que Pyodide
 * (voir `lib/execution`), et pour la même raison : garder le dépôt léger.
 *
 * La conséquence est assumée : **hors ligne, Monaco ne se charge pas.** Un
 * éditeur qui resterait figé sur un cadre vide serait pire que l'ancien, donc
 * `loader.init()` est surveillé — si le CDN ne répond pas, on retombe
 * automatiquement sur l'éditeur texte maison (`components/CodeEditor.tsx`).
 * On perd la complétion et les raccourcis, on garde un éditeur qui écrit.
 *
 * ## Le thème
 *
 * `beforeMount` définit un thème `devnet-liquid` dont les couleurs viennent
 * de `globals.css` (`lib/editor/monaco-lang.ts` les porte en littéraux, Monaco
 * ne sachant pas lire une variable CSS) : fond encre, commentaires gris
 * ardoise, et les mêmes tons par jeton que la coloration maison — quand du
 * vert ou du bleu apparaît, c'est du code, jamais un bouton.
 */

/** Le composant Monaco, chargé **côté client uniquement**. */
const Monaco = dynamic(
  () => import("@monaco-editor/react").then((mod) => mod.default),
  {
    ssr: false,
    loading: () => (
      <Box>
        <div className="flex min-h-30 items-center justify-center">
          <LoadingLogo size="md" ariaLabel="Chargement de l'éditeur de code" />
        </div>
      </Box>
    ),
  },
) as unknown as ComponentType<EditorProps>;

export interface MonacoCodeEditorProps {
  path: string;
  value: string;
  onChange: (next: string) => void;
  /** Appelé par `Ctrl/Cmd+S`. */
  onSave?: () => void;
  /** Appelé par `Ctrl/Cmd+Entrée`. */
  onRun?: () => void;
  /**
   * La sélection courante, en coordonnées Monaco (1-based).
   *
   * Sert à la présence partagée : on diffuse les deux extrémités du curseur
   * pour que les autres voient où l'on écrit. On passe des positions brutes
   * plutôt que l'objet Monaco, pour que l'appelant n'ait pas à importer
   * `monaco-editor` juste pour lire `lineNumber`/`column`.
   */
  onSelectionChange?: (selection: {
    anchor: { line: number; column: number };
    head: { line: number; column: number };
  }) => void;
  /**
   * Défilement vertical, en pixels.
   *
   * La couche de curseurs distants est posée **au-dessus** de Monaco, qui
   * gère son propre défilement : sans cette valeur, un curseur resterait
   * figé pendant qu'on fait défiler le code.
   */
  onScrollChange?: (scrollTop: number) => void;
  /**
   * Où se trouve le curseur, en coordonnées d’écran.
   *
   * La bulle de mention s’ancre au-dessus de la ligne qu’elle concerne.
   * On mesure ici, parce que Monaco est le seul à connaître la position
   * exacte d’une ligne dans son viewport ; le parent, lui, ne voit qu’un
   * cadre de hauteur fixe.
   */
  onCaretAnchor?: (anchor: {
    top: number;
    left: number;
    height: number;
    line: number;
  }) => void;
  /**
   * Une mention vient d’être demandée au clavier (`@` en fin de ligne).
   *
   * L’éditeur ne modifie **pas** le texte : il prévient le parent, qui
   * prépare le commentaire et ouvre la bulle. Un éditeur qui écrirait
   * lui-même un `@` puis perdrait le focus laisserait un caractère orphelin.
   */
  onMentionStart?: (line: number) => void;
  /**
   * Ligne à révéler à l’ouverture, pour un lien de notification
   * (`?line=42`). Le curseur s’y place sans voler le défilement.
   */
  focusLine?: number | null;
  readOnly?: boolean;
  /** Hauteur du cadre, en pixels. Monaco ne suit pas le contenu tout seul. */
  height?: number;
  /**
   * Remplir la hauteur disponible au lieu d'une hauteur fixe.
   *
   * C'est le mode de l'**IDE plein écran** : l'éditeur prend toute la
   * place que lui laisse la fenêtre, et c'est la fenêtre qui décide — pas
   * une constante en pixels qui laisserait une bande vide en bas sur un
   * grand écran et écraserait l'éditeur sur un petit.
   */
  fill?: boolean;
  /** Afficher la minimap (désactivée sur téléphone). */
  minimap?: boolean;
}

/**
 * Après combien de temps on cesse d'attendre le CDN.
 *
 * Six secondes : au-delà, la personne a déjà cru que le bouton n'avait pas
 * marché. On ne peut pas savoir « à l'avance » si un réseau lent finira par
 * répondre — on choisit donc de **servir** l'éditeur de secours, quitte à ce
 * que Monaco arrive trop tard et soit ignoré pour cette session.
 */
const MONACO_CDN_DEADLINE_MS = 6_000;

/* En dessous, la minimap redite le corps : elle ne sert plus à se repérer
   dans un document, elle est une colonne vide de 85 px. 24 lignes ≈ deux
   écrans de défilement — le seuil où une vue d'ensemble devient utile. */
const MINIMAP_MIN_LINES = 24;

/**
 * Le curseur est-il dans une chaîne ?
 *
 * Heuristique volontairement courte : on compte les guillemets non
 * échappés. Elle ne prétend pas lire tous les langages ; elle évite le
 * cas courant — `const mail = "a@` — sans transformer l’éditeur en
 * analyseur syntaxique pour un seul raccourci.
 */
function insideString(text: string): boolean {
  let quote: string | null = null;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quote && character === "\\") {
      index++;
      continue;
    }
    if (quote) {
      if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'" || character === "`") quote = character;
  }
  return quote !== null;
}

/** Nombre de lignes du contenu, sans matérialiser le texte. */
function lineCount(text: string): number {
  if (!text) return 0;
  let n = 1;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

export function MonacoCodeEditor({
  path,
  value,
  onChange,
  onSave,
  onRun,
  onSelectionChange,
  onScrollChange,
  onCaretAnchor,
  onMentionStart,
  focusLine = null,
  readOnly = false,
  height = 460,
  fill = false,
  minimap = true,
}: MonacoCodeEditorProps) {
  const [engine, setEngine] = useState<"pending" | "monaco" | "fallback">("pending");
  const desktop = useIsDesktop();
  const toast = useToast();

  // L'instance Monaco, conservée pour les boutons Copier/Coller : sur
  // téléphone, Monaco n'offre ni clavier ni menu fiable pour copier ou
  // coller — ces actions passent donc par l'API du presse-papiers, et
  // l'insertion par `executeEdits` garde l'historique d'annulation.
  const editorRef = useRef<Parameters<NonNullable<EditorProps["onMount"]>>[0] | null>(null);

  const copier = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast("Code copié", "ok");
    } catch {
      toast("Le presse-papiers est indisponible : copiez-le par la sélection", "err");
    }
  }, [toast, value]);

  const coller = useCallback(async () => {
    const editor = editorRef.current;
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      if (editor) {
        const selection = editor.getSelection();
        if (selection) {
          editor.executeEdits("devnet-clipboard", [
            { range: selection, text, forceMoveMarkers: true },
          ]);
          editor.focus();
        }
      }
    } catch {
      toast("Le presse-papiers ne peut pas être lu ici — utilisez Ctrl+V", "err");
    }
  }, [toast]);

  // Les rappels changent à chaque rendu du parent : on les lit par une
  // référence, sinon la commande clavier ajoutée à `onMount` figerait la
  // première version — et `Ctrl+S` enregistrerait toujours le premier
  // fichier ouvert.
  const saveRef = useRef(onSave);
  const runRef = useRef(onRun);
  const selectionRef = useRef(onSelectionChange);
  const scrollRef = useRef(onScrollChange);
  const anchorRef = useRef(onCaretAnchor);
  const mentionRef = useRef(onMentionStart);
  const readOnlyRef = useRef(readOnly);
  useEffect(() => {
    readOnlyRef.current = readOnly;
  }, [readOnly]);
  useEffect(() => {
    saveRef.current = onSave;
    runRef.current = onRun;
    selectionRef.current = onSelectionChange;
    scrollRef.current = onScrollChange;
    anchorRef.current = onCaretAnchor;
    mentionRef.current = onMentionStart;
  }, [onCaretAnchor, onMentionStart, onSave, onRun, onSelectionChange, onScrollChange]);

  // On interroge le chargeur pour **savoir** si Monaco arrivera. Le
  // composant seul ne dit rien en cas d'échec réseau : il reste sur son
  // écran de chargement, ce qui est indiscernable d'un blocage.
  useEffect(() => {
    let alive = true;
    const deadline = window.setTimeout(() => {
      if (alive) {
        alive = false;
        setEngine("fallback");
      }
    }, MONACO_CDN_DEADLINE_MS);

    import("@monaco-editor/react")
      .then((mod) => mod.loader.init())
      .then(() => {
        if (!alive) return;
        alive = false;
        window.clearTimeout(deadline);
        setEngine("monaco");
      })
      .catch(() => {
        if (!alive) return;
        alive = false;
        window.clearTimeout(deadline);
        setEngine("fallback");
      });

    return () => {
      alive = false;
      window.clearTimeout(deadline);
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !focusLine) return;
    const model = editor.getModel();
    if (!model) return;
    const line = Math.min(Math.max(1, focusLine), model.getLineCount());
    editor.revealLineInCenter(line);
    editor.setPosition({ lineNumber: line, column: 1 });
  }, [focusLine, path]);

  const beforeMount = useCallback((monaco: Parameters<NonNullable<EditorProps["beforeMount"]>>[0]) => {
    /* Le thème est construit depuis les variables CSS réellement rendues,
       pas depuis la table figée : les cinq thèmes de l'app doivent
       atteindre l'éditeur. `DEVNET_THEME` ne reste que si la lecture DOM
       échoue (première peinture, environnement sans CSS). */
    let theme: Parameters<typeof monaco.editor.defineTheme>[1] = DEVNET_THEME;
    try {
      theme = buildMonacoTheme(readCodePalette());
    } catch {
      theme = DEVNET_THEME;
    }
    monaco.editor.defineTheme(DEVNET_THEME_NAME, theme);
  }, []);

  /* Changer de thème sans recharger l'éditeur : on relit les jetons et on
     redéfinit. Sans ce branchement, le thème ne s'appliquait qu'au montage
     suivant — c'est-à-dire jamais pour l'onglet ouvert. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const apply = () => {
      const monaco = (window as unknown as { monaco?: typeof import("monaco-editor") }).monaco;
      if (!monaco?.editor) return;
      try {
        monaco.editor.defineTheme(DEVNET_THEME_NAME, buildMonacoTheme(readCodePalette()));
        monaco.editor.setTheme(DEVNET_THEME_NAME);
      } catch {
        /* Monaco pas encore chargé : `beforeMount` prend la relai. */
      }
    };
    /* Deux sources, parce que le thème peut changer par l'app (événement)
       ou par un autre onglet / le bouton de réglage (attribut DOM). */
    window.addEventListener(THEME_EVENT, apply);
    const obs = new MutationObserver(apply);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      window.removeEventListener(THEME_EVENT, apply);
      obs.disconnect();
    };
  }, []);

  const onMount = useCallback<OnMount>((editor, monaco) => {
    editorRef.current = editor;

    /* ── L’ancre de la bulle de mention ──
       On publie la position écran du curseur à chaque déplacement et à
       chaque défilement. Le parent peut ainsi poser la bulle juste sous
       la ligne concernée, au lieu de la reléguer en bas de l’écran. */
    const emitAnchor = () => {
      if (!anchorRef.current) return;
      const position = editor.getPosition();
      const node = editor.getDomNode();
      if (!position || !node) return;
      const point = editor.getScrolledVisiblePosition(position);
      if (!point) return;
      const rect = node.getBoundingClientRect();
      anchorRef.current({
        top: rect.top + point.top,
        left: rect.left + point.left,
        height: point.height,
        line: position.lineNumber,
      });
    };

    /* ── `@` : le geste de mention ──
       On n’insère pas le caractère ici. Le parent ajoute le commentaire
       du langage (`//`, `#`, `--`…) et ouvre la bulle ; écrire `@` puis
       perdre le focus laisserait un caractère sans destinataire. On ne
       l’intercepte qu’en fin de ligne et hors chaîne, pour ne pas voler
       un `@` d’adresse e-mail ou un décorateur. */
    const mentionSub = editor.onKeyDown((event) => {
      if (readOnlyRef.current) return;
      const native = event.browserEvent;
      if (native.key !== "@" || native.ctrlKey || native.metaKey || native.altKey) return;
      const position = editor.getPosition();
      const model = editor.getModel();
      if (!position || !model) return;
      const lineText = model.getLineContent(position.lineNumber);
      const before = lineText.slice(0, position.column - 1);
      const after = lineText.slice(position.column - 1);
      if (after.trim().length > 0) return;
      if (!before.includes("//") && !before.includes("#") && !before.includes("--") &&
          !before.includes("<!--") && insideString(before)) return;
      native.preventDefault();
      native.stopPropagation();
      // La page peut avoir défilé sans que Monaco le sache : on remesure
      // avant d’ouvrir, pour que la bulle ne se pose pas sur l’ancienne
      // position du curseur.
      emitAnchor();
      // On ouvre à la frame suivante : le `keypress` du `@` est alors
      // déjà passé, et le focus qui part dans la bulle ne peut plus y
      // écrire le caractère d’ouverture.
      const line = position.lineNumber;
      requestAnimationFrame(() => mentionRef.current?.(line));
    });

    const anchorCursorSub = editor.onDidChangeCursorPosition(emitAnchor);
    const anchorScrollSub = editor.onDidScrollChange(emitAnchor);
    // Le rouleau du parent (la colonne de page) déplace l’éditeur sans
    // émettre d’événement Monaco. En capture, on entend tous les ancêtres.
    window.addEventListener("scroll", emitAnchor, true);
    window.addEventListener("resize", emitAnchor);
    const anchorFrame = requestAnimationFrame(emitAnchor);
    editor.onDidDispose(() => {
      mentionSub.dispose();
      anchorCursorSub.dispose();
      anchorScrollSub.dispose();
      window.removeEventListener("scroll", emitAnchor, true);
      window.removeEventListener("resize", emitAnchor);
      cancelAnimationFrame(anchorFrame);
    });

    // Les deux raccourcis annoncés par l'interface. Monaco a déjà `Ctrl+F`,
    // `Ctrl+/`, `F1`, etc. ; on n'ajoute que ce qui est propre à DevNet.
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      saveRef.current?.();
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      runRef.current?.();
    });

    // Présence partagée : on transmet les deux extrémités de la sélection.
    // L'abonnement suit le cycle de vie de l'éditeur, et `selectionRef` évite
    // de réabonner (donc de perdre le focus) quand le rappel change de
    // référence à chaque rendu du parent.
    if (selectionRef.current) {
      const sub = editor.onDidChangeCursorSelection((event) => {
        const anchor = event.selection.getStartPosition();
        const head = event.selection.getEndPosition();
        selectionRef.current?.({
          anchor: { line: anchor.lineNumber, column: anchor.column },
          head: { line: head.lineNumber, column: head.column },
        });
      });
      editor.onDidDispose(() => sub.dispose());
    }

    // Le défilement déplace la couche de curseurs posée par-dessus.
    if (scrollRef.current) {
      const sub = editor.onDidScrollChange((event) => {
        scrollRef.current?.(event.scrollTop);
      });
      editor.onDidDispose(() => sub.dispose());
    }

    // Seules les actions que Monaco expose vraiment en mode autonome.
    // Les raccourcis `workbench.action.*` (palette de commandes, aller au
    // fichier ou au symbole du projet) n'existent pas hors de VSCode complet :
    // les enregistrer consommait la touche sans rien declencher. `Alt+Up/Down`,
    // `Ctrl+D`, `Ctrl+Shift+K`, `F2` et `Ctrl+.` sont deja des raccourcis par
    // defaut de Monaco - les redeclarer ne changeait rien.
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF, () => {
      editor.getAction("editor.action.formatDocument")?.run();
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyO, () => {
      editor.getAction("editor.action.quickOutline")?.run();
    });

    const host = editor.getDomNode()?.parentElement;
    if (host) {
      const layoutNow = () => {
        if (!host.isConnected || host.clientWidth === 0 || host.clientHeight === 0) return;
        editor.layout({ width: host.clientWidth, height: host.clientHeight });
      };
      const layout = () => {
        layoutNow();
        requestAnimationFrame(layoutNow);
      };
      const observer = new ResizeObserver(layout);
      observer.observe(host);
      window.addEventListener("resize", layout);
      layout();
      editor.onDidDispose(() => {
        observer.disconnect();
        window.removeEventListener("resize", layout);
      });
    }
    
  }, []);

  if (engine === "pending") {
    return (
      <Box fill={fill}>
        <div className={`flex items-center justify-center ${fill ? "h-full" : "min-h-30"}`}>
          {/* Le logo en boucle EST le message : aucun « Chargement… »
              visible, l'information reste au lecteur d'écran. */}
          <LoadingLogo size="md" ariaLabel="Chargement de l'éditeur de code" />
        </div>
      </Box>
    );
  }

  // Repli assumé : le CDN n'a pas répondu (hors ligne, réseau filtré). On
  // sert l'éditeur maison plutôt qu'un cadre vide.
  if (engine === "fallback") {
    return (
      <div className={fill ? "flex h-full min-h-0 flex-col" : ""}>
        <CodeEditor
          path={path}
          value={value}
          onChange={onChange}
          onSave={onSave}
          onRun={onRun}
          onMentionStart={onMentionStart}
          readOnly={readOnly}
          onCursorLine={(line) =>
            onSelectionChange?.({
              anchor: { line, column: 1 },
              head: { line, column: 1 },
            })
          }
        />
      </div>
    );
  }

  const language = monacoLanguage(path);

  return (
    <div
      // `data-overflow-ok` : Monaco place dans son DOM des surfaces de mesure
      // volontairement gigantesques (2^24 px) pour calculer la largeur du
      // texte. Elles sont clippées par `overflow-hidden` et n'atteignent
      // jamais la page — le document reste à la largeur du viewport. Sans
      // cette marque, la porte `layout.spec.ts` les prend pour un débordement
      // réel et échoue par intermittence, selon que Monaco est monté ou non.
      data-overflow-ok=""
      className={`overflow-hidden bg-(--color-code-bg) ${
        fill
          ? "flex h-full min-h-0 flex-col"
          : "rounded-(--radius-card) border border-line-3 shadow-sh-1 focus-within:border-signal"
      }`}
    >
      <div className={fill ? "min-h-0 flex-1" : ""}>
      <Monaco
        // `path` donne à Monaco un **modèle par fichier** : l'historique
        // d'annulation, le pliage et la position du curseur survivent au
        // changement de fichier, comme dans un vrai éditeur. Un seul modèle
        // réutilisé effacerait tout ça à chaque clic dans l'arbre.
        path={path}
        language={language}
        value={value}
        onChange={(next) => onChange(next ?? "")}
        theme={DEVNET_THEME_NAME}
        beforeMount={beforeMount}
        onMount={onMount}
        height={fill ? "100%" : `${height}px`}
        loading={
          <Box fill={fill}>
            <div className="flex items-center justify-center" style={{ height: fill ? "100%" : `${height}px` }}>
              <LoadingLogo size="md" ariaLabel="Chargement de l'éditeur de code" />
            </div>
          </Box>
        }
        options={{
          ariaLabel: `Contenu de ${path}`,
          readOnly,
          fontSize: 16,
          fontFamily:
            '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          fontLigatures: true,
          lineHeight: 25,
          tabSize: 2,
          insertSpaces: true,
          // VSCode : pliage, minimap, aides visuelles, curseur fluide.
          /* La minimap se montre quand elle dit quelque chose. Sur un
             fichier de neuf lignes, elle occupait 85 px d'une colonne de
             912 pour répéter ce que le corps affiche déjà — un bloc vide
             qui, à l'écran, passait pour un fragment cassé flottant hors
             de l'éditeur. Elle revient dès qu'un vrai défilement existe. */
          minimap: {
            enabled: minimap && desktop && lineCount(value) >= MINIMAP_MIN_LINES,
            renderCharacters: false,
            maxColumn: 90,
          },
          folding: true,
          foldingHighlight: true,
          showFoldingControls: "mouseover",
          renderLineHighlight: "all",
          renderWhitespace: "selection",
          bracketPairColorization: { enabled: true },
          guides: { bracketPairs: true, indentation: true, highlightActiveIndentation: true },
          cursorBlinking: "smooth",
          cursorSmoothCaretAnimation: "on",
          smoothScrolling: true,
          stickyScroll: { enabled: true },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          wordWrap: "off",
          trimAutoWhitespace: true,
          formatOnPaste: true,
          suggestOnTriggerCharacters: true,
          quickSuggestions: { other: true, comments: false, strings: false },
          tabCompletion: "on",
          // Les options d'aide sont posées ici, pas dans `onMount` : Monaco
          // ne monte qu'une fois, donc un `updateOptions` lié au chemin figeait
          // le réglage du premier fichier ouvert pour tous les suivants.
          parameterHints: { enabled: true },
          hover: { enabled: "on" },
          padding: { top: 12, bottom: 12 },
          scrollbar: {
            verticalScrollbarSize: 10,
            horizontalScrollbarSize: 10,
            useShadows: false,
          },
          // Un éditeur lisible sur téléphone : les barres restent fines et
          // la minimap se coupe (elle volerait un tiers de l'écran).
          overviewRulerBorder: false,
          overviewRulerLanes: 0,
          hideCursorInOverviewRuler: true,
          contextmenu: true,
        }}
      />
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-line-3/70 bg-surface-3/40 px-2.5 py-1">
        <span className="label-micro text-chalk-4 tnum">{language}</span>
        <span aria-hidden="true" className="text-chalk-4/50">·</span>
        <span className="label-micro text-chalk-4 tnum">
          {lineCount(value)} {lineCount(value) > 1 ? "lignes" : "ligne"}
        </span>
        {hasIntelliSense(path) && (
          <span className="sr-only">Analyse du langage activée</span>
        )}
        {onMentionStart && !readOnly && (
          <span className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden text-11 text-chalk-4 sm:text-12">
            <Icon name="comment" size={11} strokeWidth={1.9} className="hidden sm:block" />
            <span className="truncate">
              Tape <kbd className="rounded-(--radius-chip) border border-line-3 px-1 font-mono text-11 text-chalk-3">@</kbd> pour mentionner
            </span>
          </span>
        )}
        {/* Copier/Coller explicitement, pour le téléphone : Monaco y n'a ni
            menu fiable ni raccourci clavier, la seule façon de coller y est
            un bouton qui passe par l'API du presse-papiers. */}
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void copier()}
            aria-label="Copier le code"
            className="rounded-(--radius-input) border border-line-3 px-2 py-0.5
              text-12 font-bold text-chalk-3 transition-colors
              hover:border-signal hover:text-signal"
          >
            Copier
          </button>
          {!readOnly && (
            <button
              type="button"
              onClick={() => void coller()}
              aria-label="Coller depuis le presse-papiers"
              className="rounded-(--radius-input) border border-line-3 px-2 py-0.5
                text-12 font-bold text-chalk-3 transition-colors
                hover:border-signal hover:text-signal"
            >
              Coller
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Le cadre affiché tant que Monaco n'est pas là. */
function Box({ children, fill = false }: { children: React.ReactNode; fill?: boolean }) {
  return (
    <div
      className={`flex items-center justify-center gap-2 bg-(--color-code-bg)
        px-4 py-6 font-mono text-12 text-chalk-4 ${
          fill
            ? "h-full min-h-0 rounded-none"
            : "min-h-30 rounded-(--radius-card) border border-line-3"
        }`}
    >
      {children}
    </div>
  );
}
