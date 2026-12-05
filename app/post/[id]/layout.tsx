import type { Metadata } from "next";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const dynamic = "force-dynamic";

const FALLBACK_DESCRIPTION = "Une publication et sa discussion sur DevNet.";

function excerpt(value: string | null, max = 180): string {
  const clean = (value ?? "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * Aperçu social d'une publication.
 *
 * On ne rend une publication communautaire que si sa communauté est
 * publique : un aperçu de lien ne doit pas devenir une fuite d'un espace
 * restreint. Le texte est tronqué et les métadonnées ne contiennent que ce
 * qui est déjà visible dans la carte.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;

  try {
    const { rows } = await getPostgresPool().query<{
      title: string | null;
      text: string | null;
      code: string | null;
      author_name: string | null;
      author_pseudo: string | null;
      has_code: boolean | null;
    }>(
      `select p.title, p.text, p.code, p.author_name, p.author_pseudo, p.has_code
         from public.posts p
         left join public.communities c on c.id = p.community_id
        where p.id::text = $1
          and (p.community_id is null or c.visibility = 'public')
        limit 1`,
      [id],
    );
    const post = rows[0];
    if (!post) return { title: "Publication introuvable — DevNet" };

    const headline = post.title?.trim() || (post.has_code ? "Code partagé" : "Publication");
    const author = post.author_name?.trim() || post.author_pseudo?.trim();
    const title = author ? `${headline} par ${author} — DevNet` : `${headline} — DevNet`;
    const description =
      excerpt(post.text) ||
      excerpt(post.code) ||
      FALLBACK_DESCRIPTION;

    return {
      title,
      description,
      alternates: { canonical: `/post/${encodeURIComponent(id)}` },
      openGraph: {
        type: "article",
        title,
        description,
        url: `/post/${encodeURIComponent(id)}`,
        images: ["/og/devnet.png"],
      },
      twitter: { card: "summary_large_image", title, description, images: ["/og/devnet.png"] },
    };
  } catch {
    return { title: "Publication — DevNet", description: FALLBACK_DESCRIPTION };
  }
}

export default function PostDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
