/**
 * Substitut de `@napi-rs/image` pour la construction Workers.
 *
 * Le paquet publie des binaires natifs par plateforme : aucun ne peut être
 * chargé dans workerd. Les appelants testent `nativeImageAvailable` et
 * gardent les octets d'origine quand il est faux. Ce fichier ne sert qu'à
 * la construction Cloudflare ; Vercel continue d'utiliser le vrai binaire.
 */
export const nativeImageAvailable = false;

export const ResizeFit = {
  Fill: "fill",
  Inside: "inside",
  Outside: "outside",
} as const;

export class Transformer {
  constructor(_input: unknown) {
    throw new Error("décodage natif indisponible sur Workers");
  }

  static fromRgbaPixels(
    _pixels: Uint8Array,
    _width: number,
    _height: number,
  ): Transformer {
    throw new Error("décodage natif indisponible sur Workers");
  }

  rotate(): this {
    return this;
  }

  resize(_options: unknown): this {
    return this;
  }

  grayscale(): this {
    return this;
  }

  async metadata(): Promise<{ width: number; height: number }> {
    throw new Error("décodage natif indisponible sur Workers");
  }

  async rawPixels(): Promise<Uint8Array> {
    throw new Error("décodage natif indisponible sur Workers");
  }

  async webp(_quality?: number): Promise<Uint8Array> {
    throw new Error("encodage natif indisponible sur Workers");
  }
}
