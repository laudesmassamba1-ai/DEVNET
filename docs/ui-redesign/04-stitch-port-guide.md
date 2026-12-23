Voici comment porter la maquette **DevNet (thème Flamme)** dans une app **Next.js App Router** (React + TypeScript + CSS Modules) tout en isolant les styles pour ne pas entrer en collision avec Tailwind.

---

### 1. Tokens globaux & `@property` (`app/styles/devnet-tokens.css`)

Importe ce fichier dans ton `app/layout.tsx`. Les `@property` doivent être déclarées au niveau global pour que l'animation du dégradé conique `--ang` fonctionne.

```css
/* app/styles/devnet-tokens.css */
@property --ang {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}

@property --pc {
  syntax: '<number>';
  inherits: true;
  initial-value: 0;
}

@keyframes dn-spin-ang {
  to { --ang: 360deg; }
}

.dn-host {
  container: dn-app / inline-size;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: clip;
}

.dn {
  --e-out: cubic-bezier(0.22, 1, 0.36, 1);
  --e-sheet: cubic-bezier(0.32, 0.72, 0, 1);
  --r-card: 22px;
  --r-md: 16px;
  --r-sm: 12px;
  --flame: conic-gradient(from var(--ang), #FF7A45, #FF3D7F, #FFC53D, #FF7A45);
  --flameL: linear-gradient(90deg, #FF7A45, #FF3D7F, #FFC53D, #FF7A45);

  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: var(--canvas);
  color: var(--tx);
  font-size: 15px;
  line-height: 1.5;
  overflow: clip;
}

.dn[data-theme='dark'] {
  --canvas: #0D0E10; --card: #15171A; --raised: #1D2024; --sunk: #111215;
  --line: #272A30; --line2: #363A42;
  --tx: #F4F4F5; --tx2: #AAAFB7; --tx3: #878D96;
  --p: #FF7A45; --onp: #241007; --ptx: #FF8F5E; --psoft: rgba(255, 122, 69, 0.15);
  --c: #FF4D6D; --ctx: #FF7089; --csoft: rgba(255, 77, 109, 0.15);
  --a: #FFC53D; --atx: #FFD36E; --asoft: rgba(255, 197, 61, 0.14);
  --g: #3DDC84; --gtx: #5BE79A; --gsoft: rgba(61, 220, 132, 0.14);
  --glass: rgba(13, 14, 16, 0.8);
}

.dn[data-theme='light'] {
  --canvas: #F6F5F3; --card: #FFFFFF; --raised: #EFEDE9; --sunk: #E8E5E0;
  --line: #E4E0DA; --line2: #CFC9C0;
  --tx: #141210; --tx2: #4A4642; --tx3: #6A655F;
  --p: #FF7A45; --onp: #241007; --ptx: #C2410C; --psoft: rgba(255, 122, 69, 0.14);
  --c: #D61F4B; --ctx: #C81D46; --csoft: rgba(214, 31, 75, 0.09);
  --a: #E09B00; --atx: #8F5600; --asoft: rgba(255, 197, 61, 0.2);
  --g: #12A15A; --gtx: #0B7A43; --gsoft: rgba(18, 161, 90, 0.11);
  --glass: rgba(246, 245, 243, 0.84);
}
```

---

### 2. Isolation Tailwind & CSS Modules

Pour éviter toute collision avec Tailwind (`.card`, `.btn`, `.badge`, `.flex`, etc.) :
- **CSS Modules** (`.module.css`) génèrent des classes hashées (`FlammeShell_body__x8K2a`).
- On garde uniquement `.dn-host` et `.dn[data-theme=...]` en global pour les tokens.
- Les utilitaires Tailwind restent utilisables normalement à côté des classes CSS Modules.

---

### 3. Coque `FlammeShell` + Responsive `@container`

```tsx
// components/devnet/FlammeShell.tsx
'use client';

import { ReactNode } from 'react';
import styles from './FlammeShell.module.css';

interface FlammeShellProps {
  theme?: 'light' | 'dark';
  hideRail?: boolean;
  sidebar: ReactNode;
  rail?: ReactNode;
  tabBar: ReactNode;
  children: ReactNode;
}

export function FlammeShell({
  theme = 'light',
  hideRail = false,
  sidebar,
  rail,
  tabBar,
  children,
}: FlammeShellProps) {
  return (
    <div className="dn-host">
      <div className="dn" data-theme={theme}>
        <div className={`${styles.body} ${hideRail ? styles.noRail : ''}`}>
          <aside className={styles.side}>{sidebar}</aside>
          <main className={styles.main}>{children}</main>
          {!hideRail && rail && <aside className={styles.rail}>{rail}</aside>}
        </div>
        {tabBar}
      </div>
    </div>
  );
}
```

```css
/* components/devnet/FlammeShell.module.css */
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  position: relative;
}

.main {
  position: relative;
  min-width: 0;
  overflow-y: auto;
  padding-bottom: 110px;
}

.side,
.rail {
  display: none;
}

@container dn-app (min-width: 960px) {
  .body {
    grid-template-columns: 252px minmax(0, 1fr) 340px;
  }
  .body.noRail {
    grid-template-columns: 252px minmax(0, 1fr) 0;
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 16px 14px;
    border-right: 1px solid var(--line);
    overflow-y: auto;
  }
  .rail {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 14px 18px;
    border-left: 1px solid var(--line);
    overflow-y: auto;
  }
  .body.noRail .rail {
    display: none;
  }
  .main {
    padding-bottom: 40px;
  }
}
```

---

### 4. `StoryRail` (anneau flamme conique animé)

```tsx
// components/devnet/StoryRail.tsx
'use client';

import styles from './StoryRail.module.css';

export interface StoryItem {
  id: string;
  name: string;
  initials: string;
  seen?: boolean;
  isLive?: boolean;
}

export function StoryRail({
  stories,
  onSelect,
}: {
  stories: StoryItem[];
  onSelect: (id: string) => void;
}) {
  return (
    <div className={styles.stories}>
      {stories.map((s) => (
        <button
          key={s.id}
          type="button"
          className={`${styles.story} ${s.seen ? styles.seen : ''}`}
          onClick={() => onSelect(s.id)}
        >
          <span
            className={`${styles.ring} ${s.isLive ? styles.live : ''} ${
              s.seen ? styles.ringSeen : ''
            }`}
          >
            <span className={styles.av}>{s.initials}</span>
            {s.isLive && <span className={styles.livetag}>LIVE</span>}
          </span>
          <small>{s.name}</small>
        </button>
      ))}
    </div>
  );
}
```

```css
/* components/devnet/StoryRail.module.css */
.stories {
  display: flex;
  gap: 14px;
  padding: 6px 16px 14px;
  overflow-x: auto;
  scrollbar-width: none;
}

.story {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: 70px;
  flex: none;
}

.ring {
  width: 70px;
  height: 70px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  position: relative;
  background: var(--flame);
  animation: dn-spin-ang 5s linear infinite;
  transition: transform 0.15s var(--e-out);
}

.ringSeen {
  background: none;
  animation: none;
  box-shadow: inset 0 0 0 1.5px var(--line2);
}

.live {
  background: var(--c);
  animation: dn-live-pulse 1.6s ease-in-out infinite;
}

.av {
  width: 62px;
  height: 62px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--raised);
  font-weight: 800;
  box-shadow: 0 0 0 3px var(--canvas);
}

.livetag {
  position: absolute;
  bottom: -4px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--c);
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  padding: 1px 7px;
  border-radius: 6px;
  box-shadow: 0 0 0 2.5px var(--canvas);
}

@keyframes dn-live-pulse {
  50% { box-shadow: 0 0 0 4px var(--csoft); }
}
```

---

### 5. `TabBar` mobile-only avec indicateur `.tind` & `.hide`

```tsx
// components/devnet/TabBar.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './TabBar.module.css';

interface Tab {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export function TabBar({
  tabs,
  activeId,
  hidden = false,
  onChange,
  onCompose,
}: {
  tabs: Tab[];
  activeId: string;
  hidden?: boolean;
  onChange: (id: string) => void;
  onCompose: () => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const [indStyle, setIndStyle] = useState({ width: 0, x: 0 });

  useEffect(() => {
    const activeEl = navRef.current?.querySelector<HTMLButtonElement>(
      `[data-tab-id="${activeId}"]`
    );
    if (activeEl) {
      setIndStyle({ width: activeEl.offsetWidth, x: activeEl.offsetLeft });
    }
  }, [activeId, tabs]);

  return (
    <nav
      ref={navRef}
      className={`${styles.tabbar} ${hidden ? styles.hide : ''}`}
      aria-label="Navigation principale"
    >
      <span
        className={styles.tind}
        style={{
          width: indStyle.width,
          transform: `translateX(${indStyle.x}px)`,
        }}
      />
      {tabs.map((tab, idx) => (
        <span key={tab.id} className={styles.slot}>
          {idx === 2 && (
            <button
              type="button"
              className={styles.pub}
              onClick={onCompose}
              aria-label="Publier"
            >
              +
            </button>
          )}
          <button
            type="button"
            data-tab-id={tab.id}
            aria-current={activeId === tab.id ? 'page' : undefined}
            className={styles.tab}
            onClick={() => onChange(tab.id)}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        </span>
      ))}
    </nav>
  );
}
```

```css
/* components/devnet/TabBar.module.css */
.tabbar {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 14px;
  height: 66px;
  border-radius: 26px;
  background: var(--glass);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--line);
  display: flex;
  align-items: center;
  padding: 0 6px;
  z-index: 20;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.18);
  transition: transform 0.35s var(--e-out), opacity 0.25s;
}

.hide {
  transform: translateY(130%);
  opacity: 0;
  pointer-events: none;
}

.slot {
  display: contents;
}

.tab {
  flex: 1;
  height: 54px;
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--tx3);
  position: relative;
  z-index: 1;
  transition: color 0.2s;
}

.tab[aria-current='page'] {
  color: var(--tx);
}

.tind {
  position: absolute;
  top: 6px;
  left: 0;
  height: 54px;
  border-radius: 20px;
  background: var(--raised);
  transition: transform 0.36s var(--e-out), width 0.36s var(--e-out);
  z-index: 0;
}

.pub {
  flex: none;
  width: 52px;
  height: 44px;
  margin: 0 4px;
  border-radius: 16px;
  background: var(--flame);
  animation: dn-spin-ang 6s linear infinite;
  color: var(--onp);
  font-size: 22px;
  font-weight: 800;
  display: grid;
  place-items: center;
}

@container dn-app (min-width: 960px) {
  .tabbar {
    display: none;
  }
}
```

---

### 6. `PostCard`, `Sheet` & `LiveRoom` (extraits clés)

- **`PostCard.tsx`** : reprend `.card` (`background: var(--card); border: 1px solid var(--line); border-radius: var(--r-card); margin: 0 12px 12px; padding: 14px 14px 8px;`).
- **`BottomSheet.tsx`** : utilise `transform: translateY(105%)` → `transform: none` avec `transition: transform 0.42s var(--e-sheet)` sur mobile, et passe en modale centrée (`top: 50%; left: 50%; transform: translate(-50%, -50%)`) sous `@container dn-app (min-width: 960px)`.
- **`LiveRoom.tsx`** : carte `.live` avec badge pulsant (`--c`) et pile d'avatars `.stack`.

---

### 7. Respect de `prefers-reduced-motion` (dans `devnet-tokens.css`)

Ajoute ce bloc à la fin de `app/styles/devnet-tokens.css` pour désactiver les animations continues et raccourcir les transitions si l'utilisateur active la réduction de mouvement :

```css
@media (prefers-reduced-motion: reduce) {
  .dn *,
  .dn *::before,
  .dn *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

Souhaites-tu que je détaille le composant `MessagesPane` (bulles `.bub`, notes vocales et stickers `.stk`) ou `BottomSheet` ?