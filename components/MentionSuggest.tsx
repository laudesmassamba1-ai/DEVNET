"use client";

/**
 * Proposer des personnes pendant qu'on tape `@`.
 *
 * Le rendu des mentions existait déjà ; la saisie, non. Écrire un pseudo
 * de mémoire est le seul endroit de l'application où il fallait deviner
 * une donnée exacte — et un pseudo mal orthographié produit un lien mort,
 * sans que rien ne le signale.
 *
 * Le hook ne décide de rien : `lib/mention-suggest` dit où est la mention
 * et comment la remplacer, `searchPeople` dit qui existe. Ici, on branche
 * les deux sur une zone de texte, avec les gestes qu'on attend d'une liste
 * de suggestions : flèches, Entrée, Échap, clic.
 *
 * Rien n'est proposé tant que l'auteur n'a pas tapé `@` : aucune requête
 * réseau ne part sur une frappe ordinaire, et le composeur reste aussi
 * rapide qu'un simple `textarea`.
 *
 * Usage :
 *
 * ```tsx
 * const mention = useMentionSuggest({ inputRef, value: text, onChange: setText });
 * <div className="relative">
 *   <textarea ref={inputRef} onKeyDown={(e) => { if (mention.handleKeyDown(e)) return; … }} />
 *   {mention.list}
 * </div>
 * ```
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Avatar } from "@/components/Avatar";
import { searchPeople } from "@/lib/search";
import {
  applyMention,
  mentionQueryAt,
  rankMentionCandidates,
  type MentionQuery,
} from "@/lib/mention-suggest";
import type { UserLite } from "@/lib/types";

/** Délai avant d'interroger le serveur : on ne cherche pas à chaque touche. */
const DEBOUNCE_MS = 140;

/** Nombre de propositions visibles. Au-delà, la liste masque le texte. */
const MAX_SUGGESTIONS = 6;

type Field = HTMLTextAreaElement | HTMLInputElement;

export type MentionSuggestOptions = {
  /** La zone de texte à compléter. */
  inputRef: RefObject<Field | null>;
  /** Valeur courante, contrôlée par l'appelant. */
  value: string;
  /** Applique le nouveau texte ; le curseur est replacé par le hook. */
  onChange: (next: string) => void;
  /** Le champ est-il actif ? `false` ferme la liste sans la détruire. */
  enabled?: boolean;
};

export type MentionSuggestApi = {
  /** La liste, à rendre dans un conteneur `relative` autour du champ. */
  list: ReactNode;
  /**
   * À appeler en tête du `onKeyDown` du champ. Renvoie `true` quand la
   * touche a servi à la liste — l'appelant doit alors s'arrêter là.
   */
  handleKeyDown: (event: KeyboardEvent<HTMLElement>) => boolean;
  /** Vrai quand une liste est ouverte : utile pour retenir Entrée. */
  open: boolean;
};

export function useMentionSuggest({
  inputRef,
  value,
  onChange,
  enabled = true,
}: MentionSuggestOptions): MentionSuggestApi {
  const listId = useId();
  const [mention, setMention] = useState<MentionQuery | null>(null);
  const [people, setPeople] = useState<UserLite[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  /** Curseur au moment de la frappe : `applyMention` en a besoin. */
  const caretRef = useRef(0);
  /** Numéro de la dernière recherche : une réponse tardive est ignorée. */
  const requestRef = useRef(0);
  /** Requête déjà lancée, pour ne pas relancer la même à chaque touche. */
  const askedRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    // Toute réponse en vol devient obsolète.
    requestRef.current += 1;
  }, []);

  const close = useCallback(() => {
    cancel();
    askedRef.current = null;
    setMention(null);
    setPeople([]);
    setIndex(0);
    setLoading(false);
  }, [cancel]);

  /**
   * Lance la recherche d'une requête, après un court délai.
   *
   * Appelée depuis la frappe, jamais depuis un rendu : une liste de
   * suggestions est la conséquence d'un geste, pas d'un effet de bord.
   */
  const schedule = useCallback(
    (query: string) => {
      if (askedRef.current === query) return;
      askedRef.current = query;

      if (timerRef.current !== null) clearTimeout(timerRef.current);
      const ticket = requestRef.current + 1;
      requestRef.current = ticket;
      setLoading(true);

      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void searchPeople(query).then((result) => {
          if (requestRef.current !== ticket) return;
          setLoading(false);
          setPeople(rankMentionCandidates(result.data ?? [], query, MAX_SUGGESTIONS));
          setIndex(0);
        });
      }, DEBOUNCE_MS);
    },
    [],
  );

  /** Relit la position du curseur et décide s'il y a une mention à compléter. */
  const sync = useCallback(() => {
    const el = inputRef.current;
    if (!el || !enabled) {
      close();
      return;
    }
    const caret = el.selectionStart ?? el.value.length;
    caretRef.current = caret;
    const found = mentionQueryAt(el.value, caret);

    if (!found) {
      cancel();
      askedRef.current = null;
      setMention(null);
      setPeople([]);
      setIndex(0);
      setLoading(false);
      return;
    }

    setMention(found);
    schedule(found.query);
  }, [cancel, close, enabled, inputRef, schedule]);

  // La liste suit la frappe et les déplacements du curseur. `input` couvre
  // la saisie clavier, le collage et la correction automatique ; `keyup` et
  // `click` couvrent les flèches et les clics dans le texte.
  //
  // L'écoute de `input` vit sur `document`, pas sur le champ : dans une
  // feuille, un écouteur posé sur la cible s'exécute avant le gestionnaire
  // React et peut provoquer un rendu qui remet la valeur contrôlée à zéro
  // avant que `onChange` ne la lise. Au niveau du document, React a déjà
  // traité l'événement quand la synchronisation de la liste arrive.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;

    const onDocumentInput = (event: Event) => {
      if (event.target === el) sync();
    };
    const onCaret = () => sync();
    document.addEventListener("input", onDocumentInput);
    el.addEventListener("click", onCaret);
    el.addEventListener("keyup", onCaret);
    el.addEventListener("blur", close);

    return () => {
      document.removeEventListener("input", onDocumentInput);
      el.removeEventListener("click", onCaret);
      el.removeEventListener("keyup", onCaret);
      el.removeEventListener("blur", close);
    };
  }, [close, inputRef, sync]);

  // Une valeur vidée par l'appelant (après publication) ou un champ
  // désactivé ferme la liste. On annule la recherche en vol sans toucher à
  // l'état : la liste n'est plus rendue, et la prochaine frappe relit tout.
  useEffect(() => {
    if (!value || !enabled) cancel();
  }, [cancel, enabled, value]);

  // Le minuteur ne doit pas survivre au démontage du champ.
  useEffect(() => cancel, [cancel]);

  const accept = useCallback(
    (person: UserLite) => {
      if (!mention) return;
      const pseudo = person.pseudo ?? "";
      if (!pseudo) return;
      const next = applyMention(value, caretRef.current, mention, pseudo);
      onChange(next.text);
      close();
      // Le curseur est replacé après le rendu du nouveau texte : le poser
      // avant le ferait sauter en fin de champ.
      requestAnimationFrame(() => {
        const el = inputRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(next.caret, next.caret);
      });
    },
    [caretRef, close, inputRef, mention, onChange, value],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>): boolean => {
      if (!mention || people.length === 0) return false;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setIndex((i) => (i + 1) % people.length);
        return true;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setIndex((i) => (i - 1 + people.length) % people.length);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const person = people[index];
        if (!person) return false;
        event.preventDefault();
        accept(person);
        return true;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return true;
      }
      return false;
    },
    [accept, close, index, mention, people],
  );

  // La liste est ancrée sous le champ, pas sous le curseur : mesurer la
  // position exacte du curseur dans un `textarea` demande un miroir de
  // rendu, et une liste collée au champ se lit mieux qu'une bulle qui
  // saute à chaque ligne.
  const top = useAnchoredTop(inputRef, mention !== null);

  const visible = mention !== null && people.length > 0 && value.length > 0 && enabled;

  const list = visible ? (
    <div
      className="absolute inset-x-0 z-30"
      style={{ top }}
      // Le champ garde le focus : cliquer une proposition ne doit pas
      // déclencher le `blur` qui ferme la liste avant le clic.
      onMouseDown={(event) => event.preventDefault()}
    >
      <ul
        id={listId}
        role="listbox"
        aria-label="Personnes à mentionner"
        className="max-h-64 overflow-y-auto rounded-(--radius-input) border
          border-line-3 bg-surface-2 py-1 shadow-sh-2"
      >
        {people.map((person, i) => (
          <li key={person.id} role="option" aria-selected={i === index}>
            <button
              type="button"
              onClick={() => accept(person)}
              onMouseEnter={() => setIndex(i)}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left
                transition-colors duration-(--d-fast)
                ${i === index ? "bg-surface-3" : "hover:bg-surface-3"}`}
            >
              <Avatar name={person.prenom} handle={person.pseudo} color={person.avatar_color} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-13 font-semibold text-chalk">
                  {person.prenom}
                </span>
                <span className="block truncate text-12 text-chalk-3">
                  @{person.pseudo}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {loading ? (
        <p className="px-3 pt-1 text-11 text-chalk-4" aria-live="polite">
          recherche…
        </p>
      ) : null}
    </div>
  ) : null;

  return { list, handleKeyDown, open: visible };
}

/**
 * Position verticale de la liste, en pixels depuis le haut du champ.
 *
 * Une mesure plutôt qu'une valeur fixe : un `textarea` qui grandit avec
 * son contenu pousserait une liste à position fixe par-dessus le texte.
 */
function useAnchoredTop(inputRef: RefObject<Field | null>, open: boolean): number {
  const [top, setTop] = useState(0);

  useLayoutEffect(() => {
    if (!open) return;
    const el = inputRef.current;
    if (!el) return;
    const measure = () => setTop(el.offsetHeight + 6);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [inputRef, open]);

  return top;
}
