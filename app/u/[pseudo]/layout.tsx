import type { Metadata } from "next";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const dynamic = "force-dynamic";

const FALLBACK_DESCRIPTION =
  "Profil DevNet : publications, projets et contributions d'un développeur de la communauté.";

/**
 * Métadonnées d'un profil public.
 *
 * La page est un composant client : elle ne peut pas exporter
 * `generateMetadata`. Ce layout serveur lit donc seulement le pseudo et la
 * bio, jamais l'email ni les préférences. Une base indisponible ne casse pas
 * la page : elle retombe sur un titre générique.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ pseudo: string }>;
}): Promise<Metadata> {
  const { pseudo } = await params;
  const handle = decodeURIComponent(pseudo).trim();

  try {
    const { rows } = await getPostgresPool().query<{
      pseudo: string;
      prenom: string | null;
      bio: string | null;
    }>(
      `select pseudo, prenom, bio
         from public.users
        where lower(pseudo) = lower($1)
        limit 1`,
      [handle],
    );
    const profile = rows[0];
    if (!profile) return { title: "Profil introuvable — DevNet" };

    const name = profile.prenom?.trim() || `@${profile.pseudo}`;
    const description =
      profile.bio?.trim().slice(0, 180) || FALLBACK_DESCRIPTION;
    const title = `${name} (@${profile.pseudo}) — DevNet`;

    return {
      title,
      description,
      alternates: { canonical: `/u/${encodeURIComponent(profile.pseudo)}` },
      openGraph: {
        type: "profile",
        title,
        description,
        url: `/u/${encodeURIComponent(profile.pseudo)}`,
        images: ["/og/devnet.png"],
      },
      twitter: { card: "summary_large_image", title, description, images: ["/og/devnet.png"] },
    };
  } catch {
    return { title: "Profil — DevNet", description: FALLBACK_DESCRIPTION };
  }
}

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
