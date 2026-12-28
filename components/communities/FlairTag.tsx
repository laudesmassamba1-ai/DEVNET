import type { Flair } from "@/lib/communities";

/** Une étiquette, dans sa couleur. */
export function FlairTag({ flair }: { flair: Pick<Flair, "name" | "tone"> }) {
  return <em className="gm-tag" data-tone={flair.tone || undefined}>{flair.name}</em>;
}
