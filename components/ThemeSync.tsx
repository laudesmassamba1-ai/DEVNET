"use client";

/**
 * Le thème du compte, pour les appareils qui n'ont pas encore choisi.
 *
 * À l'inscription, le thème choisi part avec le compte
 * (`user_metadata.theme`, voir `lib/themes.ts`). Quand la session
 * apparaît sur un appareil qui n'a **jamais** réglé de thème, c'est lui
 * qui s'applique — un premier rendu dans l'habillage demandé. Dès qu'un
 * choix explicite existe sur l'appareil (`localStorage`), il gagne : un
 * thème est un réglage d'écran, pas un réglage d'identité.
 */
import { useEffect } from "react";
import { useSession } from "@/hooks/useSession";
import { readStoredTheme, setThemeAttribute, themeFromAccount } from "@/lib/themes";

export function ThemeSync() {
  const { session, loading } = useSession();

  useEffect(() => {
    if (loading || !session) return;
    if (readStoredTheme()) return;
    const fromAccount = themeFromAccount(session.user);
    if (fromAccount) setThemeAttribute(fromAccount);
  }, [loading, session]);

  return null;
}