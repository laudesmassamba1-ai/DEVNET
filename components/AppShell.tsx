"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Icon, type IconName } from "./Icon";
import { Loading } from "./Avatar";
import { useSession } from "@/hooks/useSession";
import { PublicShell } from "@/components/flamme/PublicShell";
import { DaShell } from "@/components/da/DaShell";

/** Navigation par clavier, comme dans un terminal : une touche, un écran. */
const KEY_FOCUS: Record<string, string> = {
  g: "/feed",
  m: "/messages",
  s: "/search",
  p: "/profile",
  b: "/signets",
};

/**
 * Détermine si l'élément cible reçoit du texte.
 * Couvre : INPUT, TEXTAREA, contentEditable, Monaco editor, rôle textbox/searchbox,
 * et les éditeurs custom (CodeEditor avec textarea transparent).
 */
function isTypingTarget(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable) return true;
  const role = el.getAttribute("role");
  if (role === "textbox" || role === "searchbox" || role === "combobox") return true;
  // Monaco editor : l'éditeur principal a la classe .monaco-editor
  if (el.closest(".monaco-editor")) return true;
  // CodeEditor maison : textarea transparent dans .code-editor
  if (el.closest(".code-editor")) return true;
  // Tout champ avec data-typing="true" (escape hatch pour composants custom)
  if (el.getAttribute("data-typing") === "true") return true;
  return false;
}

/**
 * La porte commune des pages protégées : session, raccourcis clavier, puis
 * la coque de la maquette (`components/flamme/FlammeShell.tsx`).
 */
export function AppShell({
  title,
  action,
  wide = false,
  immersive = false,
  rail,
  publicView = false,
  children,
}: {
  title?: string;
  /** Chemin historique de l'écran ; la coque lit désormais la route. */
  path?: string;
  action?: React.ReactNode;
  /** Contenu large : consoles, tableaux, dépôts. */
  wide?: boolean;
  /** Toute la fenêtre, sans barre basse : l'éditeur, le code d'un dépôt. */
  immersive?: boolean;
  /** Colonne de droite, sur les grands écrans. */
  rail?: React.ReactNode;
  /** Visible sans session : le profil public, par exemple. */
  publicView?: boolean;
  children: React.ReactNode;
}) {
  const { session, loading } = useSession();
  const router = useRouter();

  // Raccourcis clavier. Ignorés quand on tape dans un champ : « g » dans
  // le composeur veut dire « g », pas « aller au fil ».
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && isTypingTarget(t)) return;
      const dest = KEY_FOCUS[e.key.toLowerCase()];
      if (dest) {
        e.preventDefault();
        router.push(dest);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  useEffect(() => {
    if (!loading && !session && !publicView) router.replace("/login");
  }, [loading, session, router, publicView]);

  if (loading) {
    return (
      <div className="flex min-h-[calc(100dvh-var(--h-banner,0px))] items-center justify-center">
        <Loading label="Ouverture de la session" />
      </div>
    );
  }

  if (!session && publicView) return <PublicShell>{children}</PublicShell>;

  if (!session) return null;

  return (
    <DaShell title={title} rail={rail} action={action} wide={wide} immersive={immersive}>
      {children}
    </DaShell>
  );
}

/**
 * Le bouton d'en-tête.
 *
 * Sa taille est **le jeton**, jamais une valeur écrite : `--h-tap` est
 * déclaré « cible tactile minimale, règle dure » dans `globals.css`, et
 * une valeur écrite ici la contourne. C'était le cas : 34 px en dur, sur
 * tous les en-têtes de l'application — le bouton le plus proche du pouce
 * était le plus petit, ce qui est l'inverse de ce qu'on veut.
 *
 * La barre fait 56 px de haut : un bouton de 44 px y entre avec 6 px de
 * respiration. Il n'y a donc pas de conflit à arbitrer.
 */
export function IconButton({
  onClick,
  name,
  label,
  dataTour,
}: {
  onClick?: () => void;
  name: IconName;
  label: string;
  /** Ancre de la prise en main — `data-tour` posé sur le bouton. */
  dataTour?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      data-tour={dataTour}
      className="glass-pill mo-press flex size-(--h-tap) items-center justify-center
        rounded-[var(--radius-pill)] border-(--bw-thin) border-line-2/40 text-chalk
        transition-[background-color,color,border-color]
        duration-(--d-fast) ease-(--ease-spring)
        hover:border-signal hover:bg-signal hover:text-void"
    >
      <Icon name={name} size={16} />
    </button>
  );
}
