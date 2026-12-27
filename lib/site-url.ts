/**
 * L'adresse publique du site, sans barre finale.
 *
 * Le plan du site et robots.txt lisaient `NEXT_PUBLIC_SITE_URL`, absente en
 * production : ils y annonçaient `http://localhost:3000`. L'origine déjà
 * configurée pour OAuth et les aperçus sert maintenant partout.
 */
export function publicSiteUrl(env: Record<string, string | undefined> = process.env): string {
  const configured = env.APP_PUBLIC_ORIGIN?.trim() || env.NEXT_PUBLIC_SITE_URL?.trim();
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const url = configured || (vercel ? `https://${vercel}` : "https://devnet-brown.vercel.app");
  return url.replace(/\/+$/, "");
}
