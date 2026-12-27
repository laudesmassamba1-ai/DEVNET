/**
 * L'application GitHub qui relie les dépôts d'un membre.
 *
 * Une OAuth App dédiée reste prioritaire. Sans elle, celle de la connexion
 * suffit : la permission `repo` est demandée au moment de relier un compte,
 * jamais à la connexion. GitHub n'accepte alors qu'un retour situé **sous**
 * l'adresse déclarée pour la connexion, d'où le second chemin.
 */
export interface RepoOAuthApp {
  clientId: string;
  clientSecret: string;
  callbackPath: string;
}

export function repoOAuthApp(
  env: Record<string, string | undefined> = process.env,
): RepoOAuthApp | null {
  const pick = (id: string, secret: string, callbackPath: string): RepoOAuthApp | null => {
    const clientId = env[id]?.trim();
    const clientSecret = env[secret]?.trim();
    return clientId && clientSecret ? { clientId, clientSecret, callbackPath } : null;
  };
  return (
    pick("NEXT_PUBLIC_GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "/api/github/callback") ??
    pick("GITHUB_LOGIN_CLIENT_ID", "GITHUB_LOGIN_CLIENT_SECRET", "/api/auth/oauth/github/callback/repo")
  );
}
