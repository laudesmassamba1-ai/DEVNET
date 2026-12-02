"use client";

import { Icon, type IconName } from "@/components/Icon";

/**
 * La même icône que `Icon`, avec la classe `da-ico` : c'est elle qui porte
 * la micro-animation CSS de la DA (léger soulèvement au survol, pop sur
 * l'entrée active). L'animation est neutralisée par
 * `prefers-reduced-motion`, et le dessin vient de Lucide — une bibliothèque
 * ouverte, pas un jeu maison.
 */
export function DaIcon({
  name,
  size = 20,
  strokeWidth = 1.75,
  className = "",
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <Icon
      name={name}
      size={size}
      strokeWidth={strokeWidth}
      /* `da-ico--<nom>` donne à chaque icône son propre geste : une
         cloche qui oscille, un signet qui se remplit, un engrenage qui
         tourne. Une seule animation partagée par toutes les icônes, c'est
         un décoration ; une par caractère, c'est une intention. */
      className={`da-ico da-ico--${name} ${className}`}
    />
  );
}
