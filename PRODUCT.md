# Product

<!-- impeccable:product-schema 1 -->

Source : fiche d'identité produit (`docs/IDENTITE.md`, entretien avec Laudes du 22/11/2026), mission (`docs/MISSION.md`) et brief du 21/12/2026. Rien ici n'est inventé.

## Platform

web

## Users

Des développeurs d'Afrique francophone, sans segmentation : étudiants, professionnels, entreprises, simples curieux, tous dans le même fil et à égalité. Ils utilisent surtout un téléphone modeste (iOS Safari, Android) sur un réseau lent ou instable, et un ordinateur pour le code. Leur tâche : partager du code, rire entre devs, apprendre, publier des trouvailles.

## Product Purpose

DevNet est le réseau social de développeurs du studio KICHUB (Brazzaville). Un lieu de vie, pas un outil de travail ni un LinkedIn technique : publier son code, montrer ses projets, rencontrer d'autres devs, discuter, collaborer sur un dépôt. La collaboration et le recrutement sont des conséquences, pas des destinations. Réussite : une communauté active qui revient chaque jour.

## Positioning

DevNet complète GitHub sans l'imiter : GitHub est l'atelier, DevNet la place publique. Le post est polymorphe (texte, bloc de code, diff, sortie de terminal, lien, média) et le code s'exécute dans le fil. Le vote façon Reddit fait monter ce qui est utile ou drôle ; la réputation travaille dans l'ombre, sans classements publics.

## Operating Context

Entrée immersive : on choisit un compte et on est dans le fil, sans page marketing. Écrans : fil, publication, profils, projets et dépôts, preuves, partage de code, communautés et groupes, messagerie en temps réel (par interrogation régulière), notifications, signets, réglages, administration (tour de contrôle). Mode démonstration en mémoire, sans base.

## Capabilities and Constraints

- Next.js 16, React 19, TypeScript strict, Tailwind v4. Budget nul, offres gratuites seulement.
- Performance et économie de données sont des exigences (réseaux lents).
- Hors périmètre, à ne jamais annoncer : chiffrement de bout en bout, appels audio/vidéo, monétisation.
- Les formules (XP, niveaux, score /1000, notation bayésienne, compatibilité, preuves) ne changent pas.
- L'API v1 lue par KICHUB HQ (`/api/v1/connect`, `/system`, `/telemetry`) doit continuer à marcher.

## Brand Commitments

- Nom : DevNet. Produit du studio KICHUB ; il peut avoir sa propre identité, validée par Laudes.
- Voix neutre et professionnelle, français simple, tutoiement dans l'app. Pas de ton « drôle » imposé par la plateforme : l'humour vit dans le contenu des membres.
- Sobriété : l'app ne crie jamais. Modèle de référence cité : Apple (simplicité, cohérence, fonctions découvertes dans l'usage).
- La couleur est admise quand elle porte une information.
- Pas de violet. Pas d'animation décorative, pas de lueur, pas de gadget.

## Evidence on Hand

Données de démonstration dans `lib/demo/data` (comptes, publications, groupes, projets). Aucun témoignage, chiffre d'usage ni client réel : ne pas en fabriquer.

## Product Principles

1. La communauté passe avant la fonctionnalité.
2. Rien de mensonger, jamais : ni fausse notification, ni stat inventée, ni compte simulé hors démo.
3. La densité est une qualité : montrer du contenu plutôt que du vide.
4. Découvrir plutôt qu'expliquer : une fonction se comprend à l'usage.
5. Léger avant joli, et joli quand même.

## Accessibility & Inclusion

WCAG 2.1 AA : contraste 4,5:1, focus visible, clavier complet, cibles tactiles de 44 px, `prefers-reduced-motion` respecté, rien sous 12 px, champs à 16 px sur mobile.
