/**
 * Portées des jetons d'API.
 *
 * Un jeton ne peut jamais dépasser les droits de son propriétaire : les
 * portées marquées `adminOnly` ne sont accordées qu'à un compte `is_admin`,
 * et revérifiées à chaque appel. Une portée retirée d'un compte ne survit
 * donc pas dans un jeton créé la veille.
 */
export type ApiScopeId =
  | "read"
  | "analytics:read"
  | "telemetry:read"
  | "accounts:read"
  | "accounts:delete"
  | "admins:write"
  | "moderation:read"
  | "moderation:write";

export type ApiScope = {
  id: ApiScopeId;
  label: string;
  description: string;
  adminOnly: boolean;
};

export const API_SCOPES: readonly ApiScope[] = [
  {
    id: "read",
    label: "Profil et fil public",
    description: "Lire ton profil et les publications publiques.",
    adminOnly: false,
  },
  {
    id: "analytics:read",
    label: "Analytique",
    description: "Lire les volumes, l'activité et les cohortes de la flotte.",
    adminOnly: true,
  },
  {
    id: "telemetry:read",
    label: "Télémétrie",
    description: "Lire les sessions, erreurs, écrans et gestes instrumentés.",
    adminOnly: true,
  },
  {
    id: "accounts:read",
    label: "Annuaire",
    description: "Chercher des comptes et lister les administrateurs.",
    adminOnly: true,
  },
  {
    id: "admins:write",
    label: "Rôles",
    description: "Nommer ou retirer un administrateur.",
    adminOnly: true,
  },
  {
    id: "moderation:read",
    label: "Signalements",
    description: "Lire la file des signalements.",
    adminOnly: true,
  },
  {
    id: "moderation:write",
    label: "Décisions de modération",
    description: "Traiter ou écarter un signalement.",
    adminOnly: true,
  },
  {
    id: "accounts:delete",
    label: "Suppression de comptes",
    description: "Supprimer définitivement un compte, avec confirmation du pseudo.",
    adminOnly: true,
  },
] as const;

const BY_ID = new Map(API_SCOPES.map((scope) => [scope.id, scope]));

export function isApiScope(value: string): value is ApiScopeId {
  return BY_ID.has(value as ApiScopeId);
}

export function scopeRequiresAdmin(scope: string): boolean {
  return BY_ID.get(scope as ApiScopeId)?.adminOnly ?? true;
}

/** Nettoie une liste reçue du client : identifiants connus, uniques. */
export function cleanScopes(value: unknown): ApiScopeId[] {
  if (!Array.isArray(value)) return ["read"];
  const unique = new Set<ApiScopeId>();
  for (const item of value) {
    if (typeof item === "string" && isApiScope(item)) unique.add(item);
  }
  if (unique.size === 0) unique.add("read");
  return [...unique];
}
