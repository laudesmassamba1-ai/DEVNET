# Modération ultime — consensus gratuit

**Date** : 8 décembre 2026

Ce document décrit le fonctionnement réel du consensus de modération. Il ne
promet pas une détection parfaite : il décrit ce qui est appelé, dans quel
ordre, avec quelles limites, et ce qui se passe quand un fournisseur tombe.

## 1. Principe

Trois couches, dans cet ordre :

```text
Écriture utilisateur
  │
  ├─ 1. Moteur local (toujours actif, sans réseau)
  │     insultes, haine, menaces, liens, secrets, comportement
  │     → un blocage local certain arrête tout : aucun quota IA consommé
  │
  ├─ 2. Consensus externe (seulement si des clés existent)
  │     OpenAI Moderation  : catégories de sécurité, texte + images
  │     Groq Safeguard     : politique personnalisée (spam, arnaque, harcèlement)
  │     Cloudflare Llama Guard : second avis indépendant
  │     → appels en parallèle, timeout 1,8 s, cache 10 min
  │
  └─ 3. Politique et humain
        hold   → publication refusée avant la base
        review → publication acceptée + dossier de relecture
        allow  → publication normale
```

Le code du consensus est `lib/trust-safety/ensemble.ts`. Il est branché dans
`moderateWrite` (`lib/rest/query.ts`), donc **avant l'insertion** en base.

## 2. Ce que chaque fournisseur apporte

| Fournisseur | Force | Limite | Gratuité |
| --- | --- | --- | --- |
| **OpenAI** `omni-moderation-latest` | 13 catégories, texte et images, endpoint gratuit | Pas de catégorie spam/arnaque, pas de politique personnalisée | 250 req/min, 5 000/jour |
| **Groq** `gpt-oss-safeguard-20b` | Politique écrite par nous, spam/arnaque, raisonnement | Texte seulement, quotas plus serrés | 1 000/jour actuellement ; 100/jour à partir du 14 décembre 2026 |
| **Cloudflare** `llama-guard-3-8b` | Reste dans l'écosystème Cloudflare, second avis | Texte seulement, modèle plus ancien | 10 000 Neurons/jour |

## 3. Fusion des constats

Chaque fournisseur rend des `TrustFinding` avec :

- catégorie ;
- gravité (`info`, `warning`, `critical`) ;
- score entre 0 et 1 ;
- code d'explication ;
- fournisseur et version du modèle ;
- latence.

La fusion ajoute un constat `ensemble.consensus` **uniquement si deux
fournisseurs distincts nomment la même catégorie**. Le score est alors
légèrement renforcé, sans dépasser 1. Un désaccord ne crée pas d'accusation :
il laisse les constats d'origine et la revue humaine.

Le texte analysé n'est jamais stocké dans le cache : la clé est une empreinte
non réversible. Le cache ne contient que les constats.

## 4. Décision avant publication

| Signal | Effet |
| --- | --- |
| Blocage local certain | Refus immédiat, aucun appel externe |
| `minor_safety`, `sexual`, `hate`, `violence`, `threat`, `malware`, `secret` | Refus avant insertion |
| Autre constat `critical` (sauf automutilation) | Refus avant insertion |
| `spam`, `scam`, `doxxing`, `impersonation`, automutilation | Publication + dossier de relecture |
| Aucun constat | Publication |

Un contenu refusé n'est jamais écrit en base. Un contenu en relecture est
publié et signalé, avec le fournisseur et la catégorie dans les détails du
signal — jamais le texte.

## 5. Pannes et quotas

- Un fournisseur absent (pas de clé) est ignoré silencieusement.
- Un fournisseur en panne, lent ou en `429` est ignoré après le timeout.
- Une panne des trois ne bloque pas la modération locale.
- Le cache évite de consommer deux fois le quota pour un texte identique.
- Un blocage local certain ne consomme aucun quota.

C'est un choix **fail-open sur les fournisseurs, fail-closed sur les règles
certaines** : une panne d'OpenAI ne doit pas empêcher toute la communauté
d'écrire, mais une insulte connue reste refusée sans réseau.

## 6. Vie privée

Par défaut, `direct_messages` et `group_messages` **ne sont pas envoyés** aux
fournisseurs externes. Le moteur local continue de les filtrer. Pour changer
cela, il faut explicitement :

```bash
MODERATION_ENSEMBLE_PRIVATE=on
```

Ce choix doit être accompagné d'une base légale, d'une information claire des
personnes et d'une politique de conservation. Ce n'est pas un réglage
technique anodin.

## 7. Activation

```bash
# OpenAI — texte et images
OPENAI_API_KEY=

# Groq — politique personnalisée
GROQ_API_KEY=

# Cloudflare Workers AI — second avis
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_AI_API_TOKEN=

# Réglages
MODERATION_ENSEMBLE=auto          # off pour couper tout appel externe
MODERATION_ENSEMBLE_PROVIDERS=    # vide = tous ceux qui ont une clé
MODERATION_ENSEMBLE_TIMEOUT_MS=1800  # texte
MODERATION_IMAGE_TIMEOUT_MS=5000     # images
MODERATION_ENSEMBLE_PRIVATE=off
```

Sans aucune clé, le comportement est identique à l'ancien moteur local.

## 8. Communautés Telegram et Discord

Le consensus ci-dessus protège l'application DevNet. Les bots de messagerie
sont une autre surface, avec leurs propres règles :

### Telegram

- anti-spam natif + **Rose** pour les règles, captchas et fédérations ;
- **Shieldy** si le seul problème est l'entrée de bots ;
- **GroupHelp** pour une configuration riche sans dashboard ;
- **ModerBot** pour tester une IA gratuite texte + images, sur un groupe de
  test uniquement, après vérification de sa politique de confidentialité ;
- ne jamais donner les droits d'administration à un bot inconnu.

### Discord

- **AutoMod** natif pour les mots-clés, regex, mentions massives et liens ;
- **un seul** bot anti-spam en plus : Wick, Dyno ou Carl-bot ;
- ne pas empiler trois bots anti-spam : ils punissent deux fois le même
  message et créent des conflits ;
- MEE6 et Security réservent leurs fonctions de modération avancées au premium.

## 9. Limites assumées

- Le consensus est **textuel** ; les images sont vérifiées par OpenAI en
  data URL base64 avant stockage. Groq et Llama Guard ne les voient pas. Une
  image dont le type ou la taille sort du cadre OpenAI reste sur l'empreinte
  perceptuelle et l'heuristique locales.
- Les quotas gratuits peuvent changer ; Groq baisse son quota le
  14 décembre 2026.
- Un score n'est pas une preuve. Les sanctions automatiques restent
  interdites par la politique : `autoRemove` et `autoBan` sont faux.
- Le cache est en mémoire, par instance. Il réduit les doublons mais ne
  remplace pas un quota global.

## 10. Images

L'envoi d'une image appelle `inspectImageWithOpenAI` avant la réservation du
chemin et avant l'écriture. L'image part en data URL base64 : aucune URL
publique n'est nécessaire. Le délai est de 5 s par défaut
(`MODERATION_IMAGE_TIMEOUT_MS`).

- Catégories graves : refus avant stockage, signal `ai` écrit, aucun contenu
  conservé dans le signal.
- Autres constats : l'image est publiée puis mise en relecture.
- Panne, quota ou type non accepté : l'empreinte perceptuelle et
  l'heuristique locales restent seules, l'envoi n'est pas bloqué.

## 11. Console d'administration

`/admin/providers` (module « Fournisseurs IA ») affiche :

- les fournisseurs configurés, actifs ou simplement désactivés ;
- les quotas gratuits documentés, avec la date de baisse du quota Groq ;
- les constats enregistrés sur 24 h et 7 jours, y compris les consensus ;
- les cinquante derniers constats, avec catégorie, score et fournisseur ;
- un détail technique dépliable par constat (identifiant, cible, moteur,
  version de modèle, code d'explication), sans jamais le texte analysé.

L'écran est en lecture seule, réservé aux rôles de modération, et ne
déclenche aucun appel externe : l'ouvrir ne consomme pas de quota. Il ne
montre jamais le texte analysé. Les compteurs sont des **constats**, pas des
requêtes : un fournisseur peut avoir été appelé sans rien retenir.

## 12. Vérification

```bash
npx tsx scripts/test-moderation-ensemble.ts
npm run test:moderation
npx tsc --noEmit
```

Les tests couvrent les traductions de catégories, le refus des réponses
invalides, le consensus à deux fournisseurs et l'absence de consensus sur
`other`.
