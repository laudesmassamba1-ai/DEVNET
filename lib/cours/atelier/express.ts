/** Express, réduit à ce que le parcours enseigne : routes, middlewares, erreurs. */
import { Buffer } from "./crypto";
type Next = (error?: unknown) => void;
type Handler = ((...args: never[]) => unknown) & { pile?: Layer[] };
type Layer = { method: string | null; path: string; handler: Handler };
export type Reponse = { statut: number; corps: unknown; entetes: Record<string, string> };
type Req = { method: string; path: string; url: string; originalUrl: string; baseUrl: string; params: Record<string, string>; query: Record<string, string>; headers: Record<string, string>; body: unknown; cookies: Record<string, string>; ip: string; get: (name: string) => string | undefined; [more: string]: unknown };

function match(pattern: string, path: string, whole: boolean): { params: Record<string, string>; used: string } | null {
  if (pattern === "/" && !whole) return { params: {}, used: "" };
  const want = pattern.split("/").filter(Boolean);
  const have = path.split("/").filter(Boolean);
  if (whole ? want.length !== have.length : want.length > have.length) return null;
  const params: Record<string, string> = {};
  for (const [i, part] of want.entries()) {
    if (part.startsWith(":")) params[part.slice(1)] = decodeURIComponent(have[i]);
    else if (part !== have[i] && part !== "*") return null;
  }
  return { params, used: `/${have.slice(0, want.length).join("/")}` };
}

function router() {
  const pile: Layer[] = [];
  const add = (method: string | null) => (first: string | Handler, ...rest: (Handler | Handler[])[]) => {
    const path = typeof first === "string" ? first : "/";
    const all = [...(typeof first === "string" ? [] : [first]), ...rest].flat();
    for (const handler of all) {
      if (typeof handler !== "function") throw new TypeError(`Route.${method?.toLowerCase() ?? "use"}() requires a callback function but got a ${typeof handler}`);
      pile.push({ method, path, handler });
    }
    return self;
  };
  const self = Object.assign((() => undefined) as Handler, {
    pile,
    use: add(null),
    all: add("*"),
    get: add("GET"),
    post: add("POST"),
    put: add("PUT"),
    patch: add("PATCH"),
    delete: add("DELETE"),
  });
  return self;
}

async function walk(pile: Layer[], req: Req, res: unknown, error: unknown): Promise<{ error: unknown; ended: boolean }> {
  const { path, baseUrl } = req;
  let wrong = error;
  for (const { method, path: pattern, handler } of pile) {
    if ((res as { headersSent: boolean }).headersSent) return { error: null, ended: true };
    if (method && method !== "*" && method !== req.method) continue;
    const found = match(pattern, path, method !== null);
    if (!found) continue;
    if (handler.pile) {
      if (wrong) continue;
      req.path = path.slice(found.used.length) || "/";
      req.baseUrl = baseUrl + found.used;
      const inside = await walk(handler.pile, req, res, null);
      req.path = path;
      req.baseUrl = baseUrl;
      if (inside.ended) return inside;
      wrong = inside.error;
      continue;
    }
    if (Boolean(wrong) !== (handler.length === 4)) continue;
    req.params = { ...req.params, ...found.params };
    const next = await new Promise<{ went: boolean; error: unknown }>((resolve) => {
      const go: Next = (problem) => resolve({ went: true, error: problem ?? null });
      (res as { onEnd: () => void }).onEnd = () => resolve({ went: false, error: null });
      try {
        const args = wrong ? [wrong, req, res, go] : [req, res, go];
        Promise.resolve((handler as (...all: unknown[]) => unknown)(...args)).catch((problem) => resolve({ went: true, error: problem ?? new Error("rejet") }));
      } catch (problem) {
        resolve({ went: true, error: problem });
      }
    });
    if (!next.went) return { error: null, ended: true };
    wrong = next.error;
  }
  return { error: wrong, ended: (res as { headersSent: boolean }).headersSent };
}

const express = Object.assign(
  () => {
    const app = router();
    return Object.assign(app, {
      set: () => app,
      listen(port: number, ready?: () => void) {
        queueMicrotask(() => ready?.());
        return { close: (done?: () => void) => done?.(), address: () => ({ port }) };
      },
    });
  },
  {
    Router: router,
    raw: () => (req: Req, _res: unknown, next: Next) => {
      req.body = Buffer.from(String(req.brut ?? ""));
      next();
    },
    json: () => (req: Req, _res: unknown, next: Next) => {
      const raw = req.brut;
      if (raw === undefined) return next();
      try {
        req.body = JSON.parse(String(raw));
        next();
      } catch (problem) {
        next(Object.assign(problem as Error, { status: 400, type: "entity.parse.failed" }));
      }
    },
  },
);
export default express;

/** Envoie une requête à une application, sans réseau, et rend sa réponse. */
export async function requete(app: { pile: Layer[] }, method: string, url: string, options: { corps?: unknown; brut?: string; entetes?: Record<string, string> } = {}): Promise<Reponse> {
  const [path, search = ""] = url.split("?");
  const headers = Object.fromEntries(Object.entries(options.entetes ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
  const brut = options.brut ?? (options.corps === undefined ? undefined : JSON.stringify(options.corps));
  const req: Req = {
    method, path, url, originalUrl: url, baseUrl: "", params: {}, headers, body: undefined, brut, ip: "127.0.0.1",
    query: Object.fromEntries(new URLSearchParams(search)),
    cookies: Object.fromEntries((headers.cookie ?? "").split("; ").filter(Boolean).map((one) => one.split("="))),
    get: (name) => headers[name.toLowerCase()],
  };
  const out: Reponse = { statut: 200, corps: undefined, entetes: {} };
  const end = (body: unknown) => {
    if (res.headersSent) throw new Error("Cannot set headers after they are sent to the client");
    out.corps = body;
    res.headersSent = true;
    res.onEnd();
    res.fini.forEach((one) => one());
    return res;
  };
  const res = {
    headersSent: false,
    statusCode: 200,
    locals: {},
    fini: [] as (() => void)[],
    onEnd: () => undefined as void,
    on(name: string, run: () => void) {
      if (name === "finish") res.fini.push(run);
      return res;
    },
    status(code: number) {
      out.statut = code;
      res.statusCode = code;
      return res;
    },
    sendStatus: (code: number) => res.status(code).send(String(code)),
    set(name: string, value: string) {
      out.entetes[name.toLowerCase()] = String(value);
      return res;
    },
    setHeader: (name: string, value: string) => res.set(name, value),
    cookie(name: string, value: string, o: { httpOnly?: boolean; secure?: boolean; sameSite?: string; maxAge?: number } = {}) {
      return res.set("Set-Cookie", [`${name}=${value}`, o.maxAge === undefined ? "" : `Max-Age=${o.maxAge / 1000}`, o.httpOnly ? "HttpOnly" : "", o.secure ? "Secure" : "", o.sameSite ? `SameSite=${o.sameSite}` : ""].filter(Boolean).join("; "));
    },
    clearCookie: (name: string) => res.set("Set-Cookie", `${name}=; Max-Age=0`),
    redirect(to: number | string, target?: string) {
      res.status(typeof to === "number" ? to : 302).set("Location", target ?? String(to));
      return end(undefined);
    },
    json: (body: unknown) => {
      res.set("Content-Type", "application/json");
      return end(JSON.parse(JSON.stringify(body ?? null)));
    },
    send: (body?: unknown) => (body !== null && typeof body === "object" ? res.json(body) : end(body)),
    end: (body?: unknown) => end(body),
  };
  const result = await Promise.race([
    walk(app.pile, req, res, null),
    new Promise<never>((_, fail) => setTimeout(() => fail(new Error(`${method} ${url} : aucune réponse. As-tu oublié res.json() ou next() ?`)), 1500)),
  ]);
  if (!result.ended) {
    const problem = result.error as { status?: number; statusCode?: number } | null;
    out.statut = problem ? (problem.status ?? problem.statusCode ?? 500) : 404;
    out.corps = problem ? String(problem) : `Cannot ${method} ${path}`;
  }
  return out;
}
