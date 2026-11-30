"use client";

import { useId } from "react";
import { Icon } from "@/components/Icon";

/**
 * Un champ de mot de passe qui dit ses règles **pendant** la saisie.
 *
 * Quatre écrans portaient la contrainte dans le seul `placeholder` : le
 * texte disparaît au premier caractère tapé, exactement au moment où on en
 * a besoin. La personne qui tape un mot de passe trop court n'apprend
 * l'interdit qu'en soumettant le formulaire — et un espace réservé ne se
 * lit pas avec un lecteur d'écran comme une aide, il se remplit.
 *
 * Ici : la règle reste visible sous le champ, reliée par
 * `aria-describedby`, et les deux critères se cochent en direct. C'est ce
 * que fait déjà l'écran d'inscription soigné ; ce composant l'étend au
 * reste du produit au lieu de le recopier.
 */
export function PasswordField({
  label,
  value,
  onChange,
  error,
  autoComplete = "new-password",
  hint = "6 caractères au moins.",
  showCriteria = true,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** Message d'échec du serveur, s'il y en a un. */
  error?: string | null;
  autoComplete?: "new-password" | "current-password";
  hint?: string;
  /**
   * `false` pour un mot de passe **actuel** : on ne vérifie pas la force
   * d'un secret déjà choisi, on le fait saisir.
   */
  showCriteria?: boolean;
}) {
  const id = useId();
  const helpId = `${id}-aide`;

  const assezLong = value.length >= 6;
  const aUnChiffre = /\d/.test(value);

  return (
    <label className="block">
      <span className="label mb-1.5 block text-chalk-3">{label}</span>
      <input
        id={id}
        type="password"
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={helpId}
        aria-invalid={error ? true : undefined}
        className={`h-(--h-input) w-full rounded-(--radius-input) border bg-surface
          px-3.5 text-15 shadow-sh-1 transition-[box-shadow,border-color]
          placeholder:text-chalk-4 focus-visible:ring-2 focus-visible:ring-signal/70
          focus-visible:ring-offset-2 focus-visible:ring-offset-page
          ${error ? "border-danger" : "border-line-3"}`}
      />

      {/* L'aide reste après la saisie, et le lecteur d'écran la lit :
          `aria-describedby` n'est pas un ornement. */}
      <span id={helpId} className="mt-1.5 block font-mono text-12 text-chalk-3">
        {error ? (
          <span className="text-danger">{error}</span>
        ) : showCriteria ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Criterion ok={assezLong} done={value.length > 0}>
              6 caractères
            </Criterion>
            <Criterion ok={aUnChiffre} done={value.length > 0}>
              un chiffre
            </Criterion>
          </span>
        ) : (
          hint
        )}
      </span>
    </label>
  );
}

function Criterion({
  ok,
  done,
  children,
}: {
  ok: boolean;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className="inline-flex items-center gap-1.5"
      style={{ color: ok ? "var(--color-ok)" : "var(--color-chalk-4)" }}
    >
      {/* Trois états, trois signes : rien de tapé (pastille creuse),
          critère non rempli (croix), rempli (coche). Une aide qui ne dirait
          que « pas encore » laisse la personne deviner ce qu'elle a déjà
          obtenu. */}
      {ok || done ? (
        <Icon name={ok ? "check" : "close"} size={9} strokeWidth={2.4} />
      ) : (
        <span
          aria-hidden="true"
          className="block size-[7px] rounded-[var(--radius-pill)] border border-current"
        />
      )}
      {children}
    </span>
  );
}
