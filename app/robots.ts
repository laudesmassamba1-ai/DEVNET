import type { MetadataRoute } from "next";
import { publicSiteUrl } from "@/lib/site-url";

/*
  robots.txt — l'audit relevait que /robots.txt renvoyait la page 404
  applicative : pour un crawler, le fichier n'existe pas, ce qui n'est pas
  la même chose qu'un « autoriser tout » explicite.

  La règle est déduite de ce que l'application fait déjà. Les écrans de
  compte, de session et d'outil n'ont rien à indexer et leurs URL portent
  des identifiants ; les pages publiques du réseau, elles, sont faites pour
  être trouvées.
*/

const BASE = publicSiteUrl();

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/auth/",
          "/settings",
          "/messages",
          "/notifications",
          "/signets",
          "/bienvenue",
          "/listes",
          "/groups/rejoindre/",
          "/moderation",
          "/admin",
          "/ide/",
          "/setup",
          "/mot-de-passe-oublie",
          "/reinitialiser-mot-de-passe",
        ],
      },
    ],
    sitemap: `${BASE}/sitemap.xml`,
    host: BASE.replace(/^https?:\/\//, ""),
  };
}
