import Link from "next/link";
import { objectOf } from "@/lib/objects";

const LOOK = "break-all font-medium underline underline-offset-2 decoration-current/50 hover:decoration-current";

/**
 * Adresse écrite dans un texte (publication, commentaire, message, statut).
 *
 * Une adresse de DevNet s'ouvre ici même. Les autres s'ouvrent dans un nouvel
 * onglet, sans transmettre l'origine. Le rendu est partagé pour que toutes les
 * surfaces restent identiques.
 */
export function InlineExternalLink({ href, text, plain = false }: { href: string; text: string; plain?: boolean }) {
  const className = `${LOOK} ${plain ? "" : "text-signal"}`;
  const inside = objectOf(href);
  if (inside) return <Link href={inside.path} data-inline-link className={className}>{text.replace(/^https?:\/\//, "")}</Link>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc" title={href} data-inline-link className={className}>
      {text}
    </a>
  );
}
