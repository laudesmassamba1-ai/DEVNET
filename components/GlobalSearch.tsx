"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";

/**
 * Recherche globale de la barre supérieure.
 *
 * Elle existe parce que la barre imitait un champ de saisie sans l'être :
 * le bandeau de titre avait un fond en creux, un filet latéral et une
 * icône — la silhouette exacte d'une zone de recherche. Cliquer dedans ne
 * faisait rien. Plutôt que de masquer l'affordance, on la réalise : ce
 * champ est un vrai `input`, et il mène à la recherche qui existe déjà.
 *
 * Deux états, un seul geste :
 * · large — le champ reste ouvert, `Entrée` lance la recherche ;
 * · étroit — une icône, qui déplie le champ au toucher. Une barre de
 *   360 px ne peut pas porter un champ de 200 px et quatre commandes.
 *
 * `role="search"` place le champ dans le repère « recherche » du document,
 * que les lecteurs d'écran savent atteindre directement.
 */
export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function run(term: string) {
    const q = term.trim();
    if (!q) return;
    // Sur téléphone, le champ déplié se replie après le départ : le laisser
    // ouvert au-dessus de la page de résultats masque la barre pour rien.
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  return (
    <search className="relative flex shrink-0 items-center">
      {/* Le déclencheur étroit : seulement sous `shell`, où le champ ne
          tiendrait pas. Au-dessus, le champ est déjà visible. */}
      <button
        type="button"
        aria-label="Rechercher"
        aria-expanded={open}
        onClick={() => {
          setOpen(true);
          // Le focus vient après le dépliage : la cible n'existe qu'une
          // fois le champ rendu, et un lecteur d'écran doit atterrir sur
          // la commande qu'il vient d'actionner.
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        className="mo-press flex size-(--h-tap) items-center justify-center
          text-chalk-4 transition-colors duration-(--d-fast) hover:text-signal
          shell:hidden"
      >
        <Icon name="search" size={16} strokeWidth={1.6} />
      </button>

      {/* Le repère « recherche » est déjà porté par `<search>` : un second
          `role="search"` sur le formulaire le faisait annoncer deux fois. */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(value);
        }}
        className={`${open ? "flex" : "hidden"} items-center gap-1.5
          px-2 shell:flex`}
      >
        <label className="sr-only" htmlFor="global-search">
          Rechercher sur DevNet
        </label>
        <input
          id="global-search"
          ref={inputRef}
          type="search"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => {
            // Sans texte, le champ se retire : il ne doit pas rester
            // ouvert à rien dire sur une barre déjà pleine.
            if (!value.trim()) setOpen(false);
          }}
          placeholder="Rechercher…"
          className="h-8 w-[9.5rem] rounded-(--radius-input) border border-line-3
            bg-surface px-2.5 font-mono text-12 text-chalk placeholder:text-chalk-4
            focus:border-signal focus:outline-none focus:shadow-[0_0_0_2px_var(--glow-signal)]
            md:w-[13rem]"
        />
        <button
          type="submit"
          aria-label="Lancer la recherche"
          disabled={!value.trim()}
          className="mo-press flex size-8 shrink-0 items-center justify-center
            rounded-(--radius-input) border border-line-3 text-chalk-3
            transition-colors duration-(--d-fast) hover:border-signal
            hover:text-signal disabled:opacity-40"
        >
          <Icon name="send" size={14} />
        </button>
      </form>
    </search>
  );
}
