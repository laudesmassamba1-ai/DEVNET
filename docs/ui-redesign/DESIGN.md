---
name: DevNet Flamme
colors:
  # Couleurs de base (thème clair validé, la DA flamme)
  canvas: '#F6F5F3'
  card: '#FFFFFF'
  raised: '#EFEDE9'
  sunk: '#E8E5E0'
  line: '#E4E0DA'
  line2: '#CFC9C0'
  tx: '#141210'
  tx2: '#4A4642'
  tx3: '#6A655F'
  # Accent primaire : orange flamme
  primary: '#FF7A45'
  on-primary: '#241007'
  primary-text: '#C2410C'
  primary-soft: 'rgba(255,122,69,0.14)'
  # Accent secondaire : rose/cramoisi (live, urgent)
  secondary: '#D61F4B'
  secondary-text: '#C81D46'
  secondary-soft: 'rgba(214,31,75,0.09)'
  # Accent tertiaire : ambre (niveaux, XP, signets)
  tertiary: '#E09B00'
  tertiary-text: '#8F5600'
  tertiary-soft: 'rgba(255,197,61,0.2)'
  # Succès : vert (republier, validé)
  success: '#12A15A'
  success-text: '#0B7A43'
  success-soft: 'rgba(18,161,90,0.11)'
  # Messages envoyés : pêche
  me: '#FFE1D3'
  me-text: '#1A0B05'
  # Dégradé flamme (anneaux stories, boutons pub, badges live)
  flame: 'linear-gradient(90deg, #FF7A45, #FF3D7F, #FFC53D)'
  flame-conic: 'conic-gradient(from 0deg, #FF7A45, #FF3D7F, #FFC53D, #FF7A45)'
typography:
  fontFamily:
    display: "'Bricolage Grotesque', system-ui, sans-serif"
    body: "'Plus Jakarta Sans', system-ui, sans-serif"
    mono: "'JetBrains Mono', ui-monospace, monospace"
  fontSizes:
    xs: 12px
    sm: 13px
    base: 15px
    lg: 17px
    xl: 21px
    2xl: 26px
    3xl: 32px
  fontWeights:
    regular: 400
    medium: 500
    semibold: 600
    bold: 700
    heavy: 800
rounded:
  sm: 12px
  md: 16px
  card: 22px
  pill: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 14px
  lg: 16px
  xl: 24px
components:
  card:
    radius: 22px
    border: '1px solid #E4E0DA'
    background: '#FFFFFF'
    padding: '14px 16px'
  button-primary:
    background: '#FF7A45'
    color: '#241007'
    radius: 999px
  button-live:
    background: '#D61F4B'
    color: '#FFFFFF'
    radius: 8px
  tabbar:
    background: '#FFFFFF'
    radius: 26px
    height: 66px
    active-pill: '#FFE1D3'
  story-ring:
    size: 64px
    ring-width: 2.5px
    unseen: 'flame conic gradient, animated'
    seen: '1.5px solid #CFC9C0'
  badge:
    unread: '#D61F4B'
    live: '#D61F4B'
---

# DevNet — DA Flamme (référence : maquette HTML validée)

Réseau social francophone de développeurs. L'identité vient de la maquette prototype validée (`.impeccable/mocks/prototype/index.html`) : papier chaud, cartes blanches cernées d'un filet, accent orange flamme, un dégradé flamme (orange → rose → ambre) réservé aux éléments vivants (anneau de story non vue, bouton Publier, badge live).

## Règles absolues

- **Une couleur par bouton.** Jamais de bouton multicolore ni de dégradé sur un bouton d'action. Primaire = orange plat, live/urgent = cramoisi plat, succès = vert plat.
- **Pas de glassmorphism**, pas de gradients violets, pas d'aspect dashboard SaaS.
- **Papier d'abord** : le fond est #F6F5F3 (jamais du blanc pur en fond), les cartes sont blanches avec filet 1px #E4E0DA.
- **Titres** : Bricolage Grotesque 800 (display). **Corps** : Plus Jakarta Sans. **Code** : JetBrains Mono.
- **Rayons** : cartes 22px, blocs 16px, petits éléments 12px, pilules 999px.
- **Easing** : cubic-bezier(.22,1,.36,1) partout.
- **Densité** : compacte mais lisible ; texte minimum 12px, cibles tactiles 44px.
- **Stories** : anneau flamme animé (conic) sur les stories non vues, filet gris sur les vues.
- **Live** : badge « EN DIRECT » cramoisi, pastille pulsée.

## Interdictions

- Icônes multicolores, boutons à deux teintes, ombres portées lourdes, cadres doubles, coins vides sans justification.