/**
 * Les fichiers qu'on peut joindre à un message : documents, archives, code.
 *
 * Liste fermée : un programme (`.exe`, `.apk`, `.bat`…) n'y est pas. Le nom ne
 * suffit pas, les premiers octets doivent dire la même chose. À la lecture, un
 * fichier est toujours téléchargé, jamais ouvert dans la page.
 */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
const TEXT = "text/plain";

const BINARY: Record<string, { mime: string; heads: number[][] }> = {
  pdf: { mime: "application/pdf", heads: [[0x25, 0x50, 0x44, 0x46, 0x2d]] },
  zip: { mime: "application/zip", heads: [[0x50, 0x4b, 0x03, 0x04], [0x50, 0x4b, 0x05, 0x06]] },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", heads: [[0x50, 0x4b, 0x03, 0x04]] },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", heads: [[0x50, 0x4b, 0x03, 0x04]] },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", heads: [[0x50, 0x4b, 0x03, 0x04]] },
  odt: { mime: "application/vnd.oasis.opendocument.text", heads: [[0x50, 0x4b, 0x03, 0x04]] },
  ods: { mime: "application/vnd.oasis.opendocument.spreadsheet", heads: [[0x50, 0x4b, 0x03, 0x04]] },
  odp: { mime: "application/vnd.oasis.opendocument.presentation", heads: [[0x50, 0x4b, 0x03, 0x04]] },
  epub: { mime: "application/epub+zip", heads: [[0x50, 0x4b, 0x03, 0x04]] },
  gz: { mime: "application/gzip", heads: [[0x1f, 0x8b]] },
  tgz: { mime: "application/gzip", heads: [[0x1f, 0x8b]] },
  "7z": { mime: "application/x-7z-compressed", heads: [[0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]] },
  rar: { mime: "application/vnd.rar", heads: [[0x52, 0x61, 0x72, 0x21, 0x1a, 0x07]] },
};
const WRITTEN = ("txt md csv json log xml yml yaml toml ini env sql html css scss js mjs jsx ts tsx py java kt swift c h cpp hpp cs go rs php rb dart "
  + "r lua sh ipynb vue svelte diff patch tex srt").split(" ");

export const FILE_ACCEPT = [...Object.keys(BINARY), ...WRITTEN].map((one) => `.${one}`).join(",");

export const extensionOf = (name: string): string => (/\.([a-z0-9]{1,8})$/i.exec(name.trim())?.[1] ?? "").toLowerCase();

/** Le type servi pour ce nom, ou `null` si ce genre de fichier n'est pas accepté. */
export function fileMime(name: string): string | null {
  const ext = extensionOf(name);
  return Object.hasOwn(BINARY, ext) ? BINARY[ext].mime : WRITTEN.includes(ext) ? TEXT : null;
}

/** Les octets correspondent-ils au nom ? Un texte n'a pas d'octet nul. */
export function fileMatches(name: string, head: Uint8Array): boolean {
  const ext = extensionOf(name);
  if (Object.hasOwn(BINARY, ext)) return BINARY[ext].heads.some((one) => one.every((byte, i) => head[i] === byte));
  // Un programme renommé en `.txt` se trahit par ses premiers octets.
  const program = (head[0] === 0x4d && head[1] === 0x5a) || (head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c);
  return WRITTEN.includes(ext) && !program && !head.includes(0);
}

/** Un nom sans chemin ni caractère de contrôle, assez court pour une bulle. */
export function cleanFileName(raw: string): string {
  const name = raw.normalize("NFC").replace(/^.*[\\/]/, "").replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069"<>|]/g, "").trim();
  if (name.length <= 120) return name;
  const ext = extensionOf(name);
  return `${name.slice(0, 118 - ext.length)}….${ext}`.slice(0, 120);
}

/** « 840 Ko », « 2,4 Mo ». */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

/** L'en-tête de téléchargement, avec les accents du vrai nom. */
export const attachmentHeader = (name: string): string =>
  `attachment; filename="${name.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "") || "fichier"}"; filename*=UTF-8''${encodeURIComponent(name)}`;
