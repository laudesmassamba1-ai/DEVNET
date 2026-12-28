/** Sans accents ni majuscules, un caractère pour un caractère : « Été » se trouve avec « ete ». */
export function fold(value: string): string {
  let out = "";
  for (const char of value.normalize("NFC")) {
    const bare = char.normalize("NFD")[0] ?? char;
    const low = bare.toLowerCase();
    out += low.length === char.length ? low : char;
  }
  return out;
}
