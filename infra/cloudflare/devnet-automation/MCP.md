# MCP — état vérifié

L'objectif est qu'un agent puisse administrer Cloudflare et lire sa
documentation. Rien n'est déclaré « configuré » sans une vérification réelle.

## Vérifié le 8 décembre 2026

| Client | Version | État |
| --- | --- | --- |
| OpenCode | 1.18.32 | `cloudflare` reconnu, **authentification OAuth à faire** ; `cloudflare-docs` connecté |
| Clixad | 0.0.1-beta.50 | aucune surface MCP scriptable dans cette version ; utiliser le CLI et Git |
| Freebuff | 0.2.38 | configuration MCP gérée par le client, pas par le dépôt |
| DeepAI Code | absent de la machine | non configuré ; ne pas supposer sa compatibilité |

## OpenCode

`opencode.json` (racine du dépôt) contient les deux serveurs officiels, sans
écraser les serveurs existants :

```json
{
  "mcp": {
    "cloudflare": {
      "type": "remote",
      "url": "https://mcp.cloudflare.com/mcp",
      "enabled": true
    },
    "cloudflare-docs": {
      "type": "remote",
      "url": "https://docs.mcp.cloudflare.com/mcp",
      "enabled": true
    }
  }
}
```

Vérification :

```bash
opencode mcp list
# cloudflare        needs authentication
# cloudflare-docs   connected
```

L'authentification Cloudflare est une autorisation OAuth qui ne peut pas être
réalisée à la place de la personne titulaire du compte :

```bash
opencode mcp auth cloudflare
```

Une fois le navigateur autorisé, `opencode mcp list` doit afficher
`cloudflare connected`. Sans cette étape, le serveur existe mais aucun outil
n'est utilisable : une configuration JSON n'est pas une connexion.

## GitHub

Le serveur `https://api.githubcopilot.com/mcp/` n'est pas activé : il suppose
une offre GitHub Copilot, ce qui contredit la contrainte de budget nul.
L'accès au dépôt passe par `git` et, si disponible, `gh` — équivalents
fonctionnels pour les branches, commits, issues et Actions.

## Clixad, Freebuff, DeepAI Code

- **Clixad 0.0.1-beta.50** : `clixad --help` n'expose aucune commande MCP. Ne
  pas inventer de fichier de configuration. Utiliser `clixad` pour le code et
  `npx wrangler` pour Cloudflare.
- **Freebuff** : la configuration MCP est portée par le client, pas par un
  fichier du dépôt. Elle se règle dans l'interface du client.
- **DeepAI Code** : non installé, donc non vérifiable et non configuré.

## Règle d'or

Aucun secret ne va dans `opencode.json`, `AGENTS.md`, `README.md` ou un fichier
versionné. Les secrets Cloudflare restent dans `wrangler secret` ; les secrets
du backend restent dans les variables d'environnement Vercel.
