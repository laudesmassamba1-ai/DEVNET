"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Sheet } from "@/components/Sheet";
import { useToast } from "@/components/Toast";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { useMode } from "@/hooks/useMode";
import { api } from "@/lib/api/client";
import type { User } from "@/lib/types";

/**
 * Le menu du téléphone : tout ce que la barre basse ne peut pas porter.
 *
 * Cinq onglets tiennent en bas de l'écran ; Réglages, Signets, Projets,
 * Code et le reste n'avaient aucune porte. Le visage en haut à droite de
 * chaque page ouvre cette feuille.
 */
const PLACES: { href: string; label: string; icon: FxIconName; tone: number; count?: "notification" }[] = [
  { href: "/notifications", label: "Notifications", icon: "bell", tone: 6, count: "notification" },
  { href: "/annonces", label: "Annonces", icon: "mega", tone: 1 },
  { href: "/communities", label: "Communautés", icon: "users", tone: 4 },
  { href: "/projects", label: "Projets", icon: "fork", tone: 2 },
  { href: "/github", label: "Code", icon: "code", tone: 1 },
  { href: "/shift180", label: "Shift180", icon: "course", tone: 3 },
  { href: "/signets", label: "Signets", icon: "bookmark", tone: 5 },
  { href: "/offres", label: "Offres", icon: "brief", tone: 1 },
  { href: "/hackathons", label: "Hackathons", icon: "trophy", tone: 4 },
  { href: "/mentorat", label: "Mentorat", icon: "bulb", tone: 5 },
  { href: "/classement", label: "Classement", icon: "crown", tone: 3 },
  { href: "/listes", label: "Listes", icon: "layers", tone: 2 },
  { href: "/stickers", label: "Stickers", icon: "sticker", tone: 4 },
];

export function MenuSheet({
  open,
  onClose,
  profile,
  notifications,
}: {
  open: boolean;
  onClose: () => void;
  profile: User | null;
  notifications: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [mode, setMode] = useMode();
  const [leaving, setLeaving] = useState(false);
  const dark = mode === "sombre";

  async function leave() {
    setLeaving(true);
    try {
      const { error } = await api.auth.signOut();
      if (error) throw new Error(error.message);
      onClose();
      router.replace("/login");
    } catch {
      toast("Déconnexion impossible, réessaie", "err");
    } finally {
      setLeaving(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Menu">
      <nav className="mn" aria-label="Toutes les sections">
        {profile ? (
          <Link href="/profile" className="mn-me" onClick={onClose}>
            <Avatar
              handle={profile.pseudo}
              name={profile.prenom}
              src={profile.avatar_url}
              color={profile.avatar_color}
              px={52}
            />
            <span>
              <b>{profile.prenom || profile.pseudo}</b>
              <small>@{profile.pseudo}</small>
            </span>
            <em>Voir mon profil</em>
          </Link>
        ) : null}

        <ul className="mn-grid">
          {PLACES.map((place) => (
            <li key={place.href}>
              <Link
                href={place.href}
                onClick={onClose}
                style={{ "--bgc": `var(--av-${place.tone})`, "--fgc": `var(--av-${place.tone}-fg)` } as React.CSSProperties}
              >
                <span className="mn-ic">
                  <FxIcon name={place.icon} size={24} />
                  {place.count && notifications > 0 ? <i>{notifications > 99 ? "99+" : notifications}</i> : null}
                </span>
                {place.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="mn-rows">
          <Link href="/settings" onClick={onClose}>
            <FxIcon name="settings" size={21} />
            Réglages
          </Link>
          <button type="button" onClick={() => setMode(dark ? "clair" : "sombre")}>
            <FxIcon name={dark ? "sun" : "moon"} size={21} />
            {dark ? "Passer au thème clair" : "Passer au thème sombre"}
          </button>
          <Link href="/aide" onClick={onClose}>
            <FxIcon name="help" size={21} />
            Aide
          </Link>
          {profile?.is_admin ? (
            <>
              <Link href="/moderation" onClick={onClose}>
                <FxIcon name="flag" size={21} />
                Modération
              </Link>
              <Link href="/admin" onClick={onClose}>
                <FxIcon name="shield" size={21} />
                Console
              </Link>
            </>
          ) : null}
          <button type="button" onClick={() => void leave()} disabled={leaving}>
            <FxIcon name="logout" size={21} />
            {leaving ? "Déconnexion…" : "Se déconnecter"}
          </button>
        </div>
      </nav>
    </Sheet>
  );
}
