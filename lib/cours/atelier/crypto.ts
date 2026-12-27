/** Le module `crypto` de Node, pour l'atelier : les vrais calculs, sans réseau. */
const K: number[] = [];
const H0: number[] = [];
for (let n = 2; K.length < 64; n += 1) {
  let prime = true;
  for (let d = 2; d * d <= n; d += 1) if (n % d === 0) prime = false;
  if (!prime) continue;
  const part = (x: number) => ((x - Math.floor(x)) * 2 ** 32) | 0;
  if (H0.length < 8) H0.push(part(Math.sqrt(n)));
  K.push(part(Math.cbrt(n)));
}
const turn = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(data: Uint8Array): Uint8Array {
  const size = ((data.length + 72) >> 6) << 6;
  const block = new Uint8Array(size);
  block.set(data);
  block[data.length] = 0x80;
  const view = new DataView(block.buffer);
  view.setUint32(size - 8, Math.floor((data.length * 8) / 2 ** 32));
  view.setUint32(size - 4, (data.length * 8) >>> 0);
  const h = H0.slice();
  const w = new Int32Array(64);
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getInt32(at + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const a = w[i - 15];
      const b = w[i - 2];
      w[i] = (w[i - 16] + (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) + w[i - 7] + (turn(b, 17) ^ turn(b, 19) ^ (b >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, i] = h;
    for (let r = 0; r < 64; r += 1) {
      const x = (i + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[r] + w[r]) | 0;
      const y = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      i = g; g = f; f = e; e = (d + x) | 0; d = c; c = b; b = a; a = (x + y) | 0;
    }
    [a, b, c, d, e, f, g, i].forEach((value, k) => { h[k] = (h[k] + value) | 0; });
  }
  const out = new Uint8Array(32);
  h.forEach((value, k) => new DataView(out.buffer).setInt32(k * 4, value));
  return out;
}

const bytes = (value: string | Uint8Array) => (typeof value === "string" ? new TextEncoder().encode(value) : value);
const join = (a: Uint8Array, b: Uint8Array) => {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};
export function hmac(key: string | Uint8Array, data: string | Uint8Array): Uint8Array {
  let k = bytes(key);
  if (k.length > 64) k = sha256(k);
  const pad = (n: number) => Uint8Array.from({ length: 64 }, (_, i) => (k[i] ?? 0) ^ n);
  return sha256(join(pad(0x5c), sha256(join(pad(0x36), bytes(data)))));
}

/** Ce que Node appelle un Buffer, réduit à ce dont les leçons se servent. */
export class Octets extends Uint8Array {
  static de(value: Uint8Array): Octets {
    const out = new Octets(value.length);
    out.set(value);
    return out;
  }
  toString(form?: string): string {
    if (form === "hex") return Array.from(this, (one) => one.toString(16).padStart(2, "0")).join("");
    if (form === "base64" || form === "base64url") {
      const text = btoa(String.fromCharCode(...this));
      return form === "base64" ? text : text.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    return new TextDecoder().decode(this);
  }
}
export const Buffer = {
  alloc: (size: number) => Octets.de(new Uint8Array(size)),
  from(value: string | Uint8Array | number[], form?: string): Octets {
    if (typeof value !== "string") return Octets.de(Uint8Array.from(value));
    if (form === "hex") return Octets.de(Uint8Array.from(value.match(/../g) ?? [], (one) => parseInt(one, 16)));
    if (form === "base64" || form === "base64url") return Octets.de(Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (one) => one.charCodeAt(0)));
    return Octets.de(bytes(value));
  },
};

const collect = (end: (data: Uint8Array) => Uint8Array) => {
  let data: Uint8Array = new Uint8Array();
  const self = {
    update(more: string | Uint8Array) {
      data = join(data, bytes(more));
      return self;
    },
    digest(form?: string) {
      const out = Octets.de(end(data));
      return form ? out.toString(form) : out;
    },
  };
  return self;
};
function only(name: string) {
  if (name !== "sha256") throw new Error(`L'atelier ne connaît que sha256, pas ${name}.`);
}
export const crypto = {
  createHash(name: string) {
    only(name);
    return collect(sha256);
  },
  createHmac(name: string, key: string) {
    only(name);
    return collect((data) => hmac(key, data));
  },
  randomBytes: (size: number) => Octets.de(globalThis.crypto.getRandomValues(new Uint8Array(size))),
  randomUUID: () => {
    const b = crypto.randomBytes(16);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    return b.toString("hex").replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
  },
  pbkdf2Sync(password: string, salt: string | Uint8Array, rounds: number, size: number, name: string) {
    only(name);
    let out: Uint8Array = new Uint8Array();
    for (let block = 1; out.length < size; block += 1) {
      let u = hmac(password, join(bytes(salt), Uint8Array.of(0, 0, 0, block)));
      const sum = u.slice();
      for (let i = 1; i < rounds; i += 1) {
        u = hmac(password, u);
        for (let k = 0; k < 32; k += 1) sum[k] ^= u[k];
      }
      out = join(out, sum);
    }
    return Octets.de(out.slice(0, size));
  },
  timingSafeEqual(a: Uint8Array, b: Uint8Array) {
    if (a.length !== b.length) throw new RangeError("Input buffers must have the same byte length");
    let gap = 0;
    a.forEach((one, i) => { gap |= one ^ b[i]; });
    return gap === 0;
  },
};

const pack = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const LIFE: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
class JsonWebTokenError extends Error { name = "JsonWebTokenError"; }
class TokenExpiredError extends JsonWebTokenError { name = "TokenExpiredError"; }
export const jsonwebtoken = {
  JsonWebTokenError,
  TokenExpiredError,
  sign(payload: Record<string, unknown>, secret: string, options: { expiresIn?: string | number } = {}) {
    if (!secret) throw new Error("secretOrPrivateKey must have a value");
    const iat = Math.floor(Date.now() / 1000);
    const life = options.expiresIn;
    const seconds = typeof life === "number" ? life : life ? parseFloat(life) * (LIFE[life.replace(/[\d\s.-]/g, "")] ?? 1) : null;
    const text = `${pack({ alg: "HS256", typ: "JWT" })}.${pack({ ...payload, iat, ...(seconds === null ? {} : { exp: iat + seconds }) })}`;
    return `${text}.${Octets.de(hmac(secret, text)).toString("base64url")}`;
  },
  verify(token: string, secret: string) {
    const [head, body, mark] = String(token ?? "").split(".");
    if (!mark) throw new JsonWebTokenError("jwt malformed");
    if (Octets.de(hmac(secret, `${head}.${body}`)).toString("base64url") !== mark) throw new JsonWebTokenError("invalid signature");
    const value = JSON.parse(Buffer.from(body, "base64url").toString());
    if (value.exp !== undefined && value.exp <= Date.now() / 1000) throw new TokenExpiredError("jwt expired");
    return value;
  },
  decode: (token: string) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()),
};
