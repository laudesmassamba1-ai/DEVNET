/**
 * Adresse écrite dans un texte (publication, commentaire, légende de statut).
 *
 * C'est un lien, pas un article : elle s'ouvre dans un nouvel onglet, sans
 * transmettre l'origine, et n'apporte aucune carte. Le rendu est partagé pour
 * que les trois surfaces restent identiques.
 */
export function InlineExternalLink({ href, text }: { href: string; text: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow ugc"
      title={href}
      data-inline-link
      className="break-all font-medium text-signal underline underline-offset-2
        decoration-signal/50 hover:decoration-signal"
    >
      {text}
    </a>
  );
}
