import type { MetadataRoute } from "next";

/*
  sitemap.xml — même constat que robots.txt : la route renvoyait la page
  404 de l'application.

  Seules les pages publiques entrent ici. Les pages de compte sont
  irrecevables par un crawler (elles redirigent vers /login hors session),
  et les URL de profil portent un pseudo qui change : les promettre dans un
  sitemap reviendrait à publier des liens qui meurent. La liste est donc
  volontairement courte et stable — un sitemap incomplet mais vrai vaut
  mieux qu'un sitemap complet qui ment.
*/

const BASE =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "http://localhost:3000";

const PAGES: Array<{ path: string; priority: number; frequency: MetadataRoute.Sitemap[number]["changeFrequency"] }> = [
  { path: "/login", priority: 0.9, frequency: "monthly" },
  { path: "/register", priority: 0.9, frequency: "monthly" },
  { path: "/a-propos", priority: 0.8, frequency: "monthly" },
  { path: "/aide", priority: 0.7, frequency: "weekly" },
  { path: "/cgu", priority: 0.3, frequency: "yearly" },
  { path: "/confidentialite", priority: 0.3, frequency: "yearly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return PAGES.map((p) => ({
    url: `${BASE}${p.path}`,
    lastModified: now,
    changeFrequency: p.frequency,
    priority: p.priority,
  }));
}
