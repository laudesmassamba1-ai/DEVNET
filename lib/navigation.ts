const PARENT_ROUTES: Record<string, string> = {
  communities: "/communities",
  diplome: "/shift180",
  groups: "/groups",
  github: "/github",
  ide: "/projects",
  post: "/feed",
  projects: "/projects",
  shift180: "/shift180",
};

export function getBackFallback(pathname: string): string | null {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0 || pathname === "/feed") return null;

  if (segments[0] === "admin" && segments.length > 1) return "/admin";
  if (segments[0] === "u" && segments.length > 2) {
    return `/u/${segments[1]}`;
  }

  // Une offre revient aux offres, et les offres au tableau des annonces.
  if (segments.length === 1 && (segments[0] === "offres" || segments[0] === "hackathons")) return "/annonces";

  const parent = PARENT_ROUTES[segments[0]];
  if (parent) return segments.length === 1 && parent === `/${segments[0]}` && segments[0] === "shift180" ? "/feed" : parent;

  return segments.length > 1 ? `/${segments[0]}` : "/feed";
}
