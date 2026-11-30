/**
 * Filet de séparation — la trace discrète de l'atelier.
 *
 * La bande tissée dessinait un motif diagonal qui ressemblait, à l'écran,
 * à un artefact de rendu. Une séparation n'a pas besoin de raconter une
 * métaphore : un dégradé d'un pixel suffit, et laisse le contenu respirer.
 */

const TONES = {
  signal: "from-signal/70 via-signal/20 to-transparent",
  phosphor: "from-phosphor/60 via-phosphor/15 to-transparent",
  line: "from-line-3 via-line-2 to-transparent",
} as const;

export function WovenBand({
  tone = "signal",
  className = "",
}: {
  tone?: keyof typeof TONES;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`h-px w-full bg-gradient-to-r ${TONES[tone]} ${className}`}
    />
  );
}
