# devnet-ligne

La ligne ouverte de DevNet, sur l'offre gratuite de Cloudflare. Elle dit à un
appareil que quelque chose a bougé ; l'appareil demande alors les nouveautés à
DevNet. Aucun texte, nom ou fichier ne passe ici.

Limites gratuites : 100 000 demandes par jour. Une annonce ou une ouverture
compte pour une demande, vingt signaux « écrit… » comptent pour une seule, et
une ligne silencieuse ne compte pas.

## Essayer

```bash
npx tsx scripts/test-line.ts
```

## Mettre en ligne

```bash
bash scripts/set-live-line.sh
```

Le script publie le service, crée le secret et le pose des deux côtés sans
l'afficher. Sans lui, DevNet continue avec son appel espacé.
