/**
 * QR code (ISO 18004), mode octets, correction moyenne, versions 1 à 10.
 *
 * Fait à la main pour ne pas charger une dépendance : une adresse de profil ou
 * un lien d'application de codes tient toujours dans 213 octets.
 */
/** Par version : octets de correction par bloc, puis nombre de blocs (niveau M). */
const EC: [number, number][] = [[10, 1], [16, 1], [26, 1], [18, 2], [24, 2], [16, 4], [18, 4], [22, 4], [22, 5], [26, 5]];
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];

function gfMul(a: number, b: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((b >>> i) & 1) * a;
  }
  return z;
}

export function reedSolomon(data: number[], degree: number): number[] {
  const divisor = new Array<number>(degree).fill(0);
  divisor[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) divisor[j] = gfMul(divisor[j], root) ^ (divisor[j + 1] ?? 0);
    root = gfMul(root, 2);
  }
  const rest = new Array<number>(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift()!;
    rest.push(0);
    divisor.forEach((d, i) => (rest[i] ^= gfMul(d, factor)));
  }
  return rest;
}

/** Les quinze bits de format, niveau M. */
export function formatBits(mask: number): number {
  let rest = mask;
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
  return ((mask << 10) | rest) ^ 0x5412;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function codewords(text: string): { version: number; words: number[] } | null {
  const data = [...new TextEncoder().encode(text)];
  const version = EC.findIndex(([ec, blocks], i) => data.length + (i >= 9 ? 3 : 2) <= TOTAL[i] - ec * blocks) + 1;
  if (version === 0) return null;
  const [ec, blocks] = EC[version - 1];
  const capacity = TOTAL[version - 1] - ec * blocks;
  const bits: number[] = [];
  const push = (value: number, size: number) => {
    for (let i = size - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(4, 4);
  push(data.length, version >= 10 ? 16 : 8);
  data.forEach((byte) => push(byte, 8));
  push(0, Math.min(4, capacity * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const bytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 0xec; bytes.length < capacity; pad ^= 0xec ^ 0x11) bytes.push(pad);
  // Les blocs courts d'abord ; on entrelace ensuite données puis correction.
  const short = blocks - (capacity % blocks);
  const size = Math.floor(capacity / blocks);
  const parts: number[][] = [];
  for (let i = 0, at = 0; i < blocks; i++) {
    const length = size + (i < short ? 0 : 1);
    parts.push(bytes.slice(at, at + length));
    at += length;
  }
  const checks = parts.map((part) => reedSolomon(part, ec));
  const words: number[] = [];
  for (let i = 0; i <= size; i++) for (const part of parts) if (i < part.length) words.push(part[i]);
  for (let i = 0; i < ec; i++) for (const check of checks) words.push(check[i]);
  return { version, words };
}

function penalty(m: boolean[][]): number {
  const n = m.length;
  let score = 0;
  let dark = 0;
  const finder = [true, false, true, true, true, false, true];
  for (const flip of [false, true]) {
    const at = (a: number, b: number) => (flip ? m[b]?.[a] : m[a]?.[b]) ?? false;
    for (let a = 0; a < n; a++) {
      let run = 0;
      for (let b = 0; b < n; b++) {
        run = b > 0 && at(a, b) === at(a, b - 1) ? run + 1 : 1;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
        if (b <= n - 7 && finder.every((v, i) => at(a, b + i) === v)) {
          const clear = (from: number) => [0, 1, 2, 3].every((i) => !at(a, from + i));
          if (clear(b - 4) || clear(b + 7)) score += 40;
        }
      }
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (m[y][x]) dark += 1;
      if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) score += 3;
    }
  }
  return score + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}

/** La grille du code, `true` pour un module sombre. `null` si le texte est trop long. */
export function qrMatrix(text: string, forced?: number): boolean[][] | null {
  const coded = codewords(text);
  if (!coded) return null;
  const { version, words } = coded;
  const n = version * 4 + 17;
  const grid = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const fixed = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const set = (x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    grid[y][x] = on;
    fixed[y][x] = true;
  };
  for (let i = 0; i < n; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const far = Math.max(Math.abs(dx), Math.abs(dy));
      set(cx + dx, cy + dy, far !== 2 && far !== 4);
    }
  }
  if (version > 1) {
    const last = n - 7;
    const spots = version < 7 ? [6, last] : [6, 6 + (last - 6) / 2, last];
    for (const x of spots) for (const y of spots) {
      if ((x === 6 && y === 6) || (x === 6 && y === last) || (x === last && y === 6)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  const drawFormat = (mask: number) => {
    const bits = formatBits(mask);
    const bit = (i: number) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  drawFormat(0);
  if (version >= 7) {
    let rest = version;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const bits = (version << 12) | rest;
    for (let i = 0; i < 18; i++) {
      const on = ((bits >>> i) & 1) === 1;
      set(n - 11 + (i % 3), Math.floor(i / 3), on);
      set(Math.floor(i / 3), n - 11 + (i % 3), on);
    }
  }
  let at = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) {
      for (const x of [right, right - 1]) {
        const y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (fixed[y][x]) continue;
        grid[y][x] = at < words.length * 8 && ((words[at >>> 3] >>> (7 - (at & 7))) & 1) === 1;
        at += 1;
      }
    }
  }
  const masked = (mask: number) => {
    drawFormat(mask);
    return grid.map((row, y) => row.map((on, x) => (fixed[y][x] ? on : on !== MASKS[mask](x, y))));
  };
  if (forced !== undefined) return masked(forced);
  return MASKS.map((_, mask) => masked(mask)).reduce((best, one) => (penalty(one) < penalty(best) ? one : best));
}

/** Le tracé SVG de la grille : un module vaut une unité. */
export function qrPath(matrix: boolean[][]): string {
  return matrix.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ""))).join("");
}
