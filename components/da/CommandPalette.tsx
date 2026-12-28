"use client";

import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Icon, type IconName } from "@/components/Icon";
import { Kbd } from "@/components/ui/Kbd";
import { useSession } from "@/hooks/useSession";
import { useMode } from "@/hooks/useMode";
import {
  OPEN_NEW_MESSAGE_EVENT,
  OPEN_POST_COMPOSER_EVENT,
} from "@/lib/ui-events";

/**
 * La palette de commandes — un seul endroit pour aller, créer, régler.
 *
 * Elle ne remplace aucune navigation : elle double les gestes qui
 * existent déjà, sans en inventer. Chaque commande mène à une route
 * réelle ou déclenche un événement déjà écouté par l’application. Une
 * entrée qui ne ferait rien serait pire que pas d’entrée du tout.
 *
 * Le clavier est le mode principal : flèches pour choisir, Entrée pour
 * exécuter, Échap pour rendre la main. La souris reste possible, mais
 * elle n’est pas nécessaire.
 */

type Group = "Recherche" | "Aller" | "Faire" | "Compte";

type Command = {
  id: string;
  label: string;
  group: Group;
  icon: IconName;
  hint?: string;
  keywords?: string;
  run: () => void;
};

const GROUP_ORDER: Group[] = ["Recherche", "Aller", "Faire", "Compte"];

/** Retire les accents et la casse : « parametres » trouve « Paramètres ». */
function normalise(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { profile } = useSession();
  const [mode, setMode] = useMode();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [mounted, setMounted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  /* La fermeture vient du parent : sa fonction peut être recréée à chaque
     rendu. On la lit par référence, sinon l'effet se rejouerait à chaque
     frappe, remettrait la requête à zéro et volerait le focus. */
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    function onEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
      }
    }
    window.addEventListener("keydown", onEscape);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onEscape);
      document.body.style.overflow = previousOverflow;
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => router.push(href);
    return [
      {
        id: "feed",
        label: "Aller au fil",
        group: "Aller",
        icon: "feed",
        hint: "G F",
        keywords: "accueil publications",
        run: go("/feed"),
      },
      {
        id: "messages",
        label: "Ouvrir les messages",
        group: "Aller",
        icon: "messages",
        hint: "G M",
        keywords: "conversations discussions dm",
        run: go("/messages"),
      },
      {
        id: "notifications",
        label: "Voir les notifications",
        group: "Aller",
        icon: "notifications",
        hint: "G N",
        keywords: "alertes activite",
        run: go("/notifications"),
      },
      {
        id: "search",
        label: "Chercher des personnes ou des posts",
        group: "Aller",
        icon: "search",
        hint: "G S",
        keywords: "recherche explorer decouvrir",
        run: go("/search"),
      },
      {
        id: "profile",
        label: "Mon profil",
        group: "Compte",
        icon: "profile",
        hint: "G P",
        keywords: "compte identite bio",
        run: go("/profile"),
      },
      {
        id: "bookmarks",
        label: "Mes signets",
        group: "Compte",
        icon: "bookmark",
        hint: "G B",
        keywords: "enregistre sauvegarde",
        run: go("/signets"),
      },
      {
        id: "settings",
        label: "Paramètres",
        group: "Compte",
        icon: "settings",
        keywords: "reglages preferences compte securite apparence",
        run: go("/settings"),
      },
      { id: "board", label: "Annonces", group: "Aller", icon: "notifications", keywords: "offres emploi stage hackathon atelier rendez-vous", run: go("/annonces") },
      { id: "offers", label: "Offres et stages", group: "Aller", icon: "package", keywords: "emploi stage alternance mission travail", run: go("/offres") },
      { id: "hackathons", label: "Hackathons", group: "Aller", icon: "trophy", keywords: "equipe concours evenement", run: go("/hackathons") },
      { id: "mentoring", label: "Mentorat", group: "Aller", icon: "groups", keywords: "mentor aide accompagner", run: go("/mentorat") },
      { id: "ranking", label: "Classement", group: "Aller", icon: "trophy", keywords: "points top score", run: go("/classement") },
      { id: "lists", label: "Mes listes", group: "Aller", icon: "layers", keywords: "ranger membres fil", run: go("/listes") },
      {
        id: "projects",
        label: "Explorer les projets",
        group: "Aller",
        icon: "package",
        keywords: "code depots travail",
        run: go("/projects"),
      },
      {
        id: "groups",
        label: "Voir les groupes",
        group: "Aller",
        icon: "groups",
        keywords: "communaute equipe",
        run: go("/groups"),
      },
      {
        id: "compose",
        label: "Écrire une publication",
        group: "Faire",
        icon: "plus",
        hint: "N",
        keywords: "post publier creer nouveau",
        run: () => {
          if (window.location.pathname === "/feed") window.dispatchEvent(new Event(OPEN_POST_COMPOSER_EVENT));
          else router.push("/feed?compose=1");
        },
      },
      {
        id: "new-message",
        label: "Démarrer une conversation",
        group: "Faire",
        icon: "edit",
        keywords: "message ecrire dm nouveau",
        run: () => {
          router.push("/messages?new=1");
          window.dispatchEvent(new Event(OPEN_NEW_MESSAGE_EVENT));
        },
      },
      {
        id: "theme",
        label: mode === "sombre" ? "Passer au clair" : "Passer au noir",
        group: "Faire",
        icon: mode === "sombre" ? "sun" : "moon",
        keywords: "apparence theme sombre noir clair",
        run: () => setMode(mode === "sombre" ? "clair" : "sombre"),
      },
      ...(profile?.is_admin
        ? [{
            id: "admin",
            label: "Administration",
            group: "Compte" as const,
            icon: "lock" as const,
            keywords: "moderation verification equipe",
            run: go("/admin"),
          }]
        : []),
    ];
  }, [profile?.is_admin, router, setMode, mode]);

  const filtered = useMemo(() => {
    const needle = normalise(query);
    if (!needle) return commands;
    return commands.filter((command) =>
      normalise(`${command.label} ${command.keywords ?? ""} ${command.group}`).includes(needle),
    );
  }, [commands, query]);

  /** La requête libre reste une commande : Entrée ouvre la recherche. */
  const searchCommand: Command | null = query.trim()
    ? {
        id: "search-query",
        label: `Rechercher « ${query.trim()} »`,
        group: "Recherche",
        icon: "search",
        run: () => router.push(`/search?q=${encodeURIComponent(query.trim())}`),
      }
    : null;
  const visible = searchCommand ? [searchCommand, ...filtered] : filtered;
  const safeActive = visible.length === 0 ? 0 : Math.min(active, visible.length - 1);
  const activeCommand = visible[safeActive];

  function choose(command: Command) {
    onClose();
    command.run();
  }

  function onPanelKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => (visible.length ? (current + 1) % visible.length : 0));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) =>
        visible.length ? (current - 1 + visible.length) % visible.length : 0,
      );
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (activeCommand) choose(activeCommand);
      return;
    }
    if (event.key === "Tab") {
      const focusables = panelRef.current?.querySelectorAll<HTMLElement>(
        "input, button:not([disabled])",
      );
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-(--z-modal) flex items-start justify-center
        bg-void/55 px-3 pt-[max(10vh,64px)] backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Palette de commandes"
        onKeyDown={onPanelKeyDown}
        className="w-full max-w-[580px] overflow-hidden rounded-(--radius-card)
          border border-line-3 bg-surface text-chalk shadow-(--elev-3)"
      >
        <div
          className="flex items-center gap-3 border-b border-line-2 px-4"
          data-palette-field
        >
          <Icon name="search" size={17} className="text-chalk-4" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Chercher une commande"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              activeCommand ? `${listId}-${activeCommand.id}` : undefined
            }
            placeholder="Aller à, créer, changer de thème…"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            className="min-h-(--h-tap) min-w-0 flex-1 border-0 bg-transparent py-3
              text-15 text-chalk outline-none focus-visible:outline-none
              placeholder:text-chalk-4"
          />
          <Kbd>Échap</Kbd>
        </div>

        <div
          id={listId}
          role="listbox"
          aria-label="Commandes"
          className="max-h-[min(58vh,430px)] overflow-y-auto overscroll-contain p-1.5"
        >
          {visible.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <Icon name="command" size={22} className="mx-auto mb-2 text-chalk-4" />
              <p className="text-14 font-medium text-chalk-2">Aucune commande</p>
              <p className="mt-1 text-12 text-chalk-4">
                Essaie « messages », « profil » ou « thème ».
              </p>
            </div>
          ) : (
            GROUP_ORDER.map((group) => {
              const rows = visible.filter((command) => command.group === group);
              if (rows.length === 0) return null;
              return (
                <div key={group} role="presentation" className="mb-1 last:mb-0">
                  <div className="px-2.5 pb-1 pt-2.5 text-10 font-semibold
                    text-chalk-4">
                    {group}
                  </div>
                  {rows.map((command) => {
                    const index = visible.indexOf(command);
                    const selected = index === safeActive;
                    return (
                      <button
                        key={command.id}
                        id={`${listId}-${command.id}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onMouseMove={() => setActive(index)}
                        onClick={() => choose(command)}
                        className={`flex min-h-11 w-full items-center gap-3 rounded-(--radius-input)
                          border-l-2 px-2.5 text-left text-14 transition-colors
                          ${selected
                            ? "border-signal bg-signal/10 text-chalk"
                            : "border-transparent text-chalk-2 hover:bg-surface-2 hover:text-chalk"}`}
                      >
                        <Icon
                          name={command.icon}
                          size={16}
                          className={selected ? "text-signal" : "text-chalk-4"}
                        />
                        <span className="min-w-0 flex-1 truncate">{command.label}</span>
                        {command.hint ? <Kbd>{command.hint}</Kbd> : null}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-line-2 px-4 py-2.5
          text-11 text-chalk-4">
          <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> choisir</span>
          <span className="flex items-center gap-1.5"><Kbd>↵</Kbd> ouvrir</span>
          <span className="ml-auto hidden text-10 sm:inline">
            DevNet
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
