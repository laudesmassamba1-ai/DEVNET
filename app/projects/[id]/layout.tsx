import type { Metadata } from "next";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const dynamic = "force-dynamic";

const FALLBACK_DESCRIPTION =
  "Projet DevNet : code, suivi, contributeurs et déploiements d'une équipe de développeurs.";

/**
 * Métadonnées d'un projet public.
 *
 * Le projet est lisible sans session ; son aperçu de lien doit donc l'être
 * aussi. On ne rend que le nom, la description et la langue — pas les
 * réglages privés ni la liste des membres.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;

  try {
    const { rows } = await getPostgresPool().query<{
      name: string;
      description: string | null;
      language: string | null;
    }>(
      `select name, description, language
         from public.projects
        where id::text = $1
        limit 1`,
      [id],
    );
    const project = rows[0];
    if (!project) return { title: "Projet introuvable — DevNet" };

    const title = `${project.name} — Projet DevNet`;
    const description =
      project.description?.trim().slice(0, 180) ||
      (project.language
        ? `Projet ${project.language} sur DevNet : code, suivi et contributeurs.`
        : FALLBACK_DESCRIPTION);

    return {
      title,
      description,
      alternates: { canonical: `/projects/${encodeURIComponent(id)}` },
      openGraph: {
        type: "website",
        title,
        description,
        url: `/projects/${encodeURIComponent(id)}`,
        images: ["/og/devnet.png"],
      },
      twitter: { card: "summary_large_image", title, description, images: ["/og/devnet.png"] },
    };
  } catch {
    return { title: "Projet — DevNet", description: FALLBACK_DESCRIPTION };
  }
}

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  return children;
}
