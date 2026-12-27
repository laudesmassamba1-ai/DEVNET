/**
 * L'atelier : ce qui tourne dans le cadre isolé d'un exercice.
 *
 * Compilé par `scripts/build-cours.ts` dans `public/cours/atelier.js`. Le cadre
 * n'a ni session ni accès à DevNet ; il répond seulement par `postMessage`.
 */
import * as React from "react";
import * as ReactDOM from "react-dom";
import * as ReactDOMClient from "react-dom/client";
import { Buffer, crypto as nodeCrypto, jsonwebtoken } from "./crypto";
import express, { requete } from "./express";
import * as mongodb from "./mongo";
import * as router from "./router";

type Result = { nom: string; ok: boolean; dit?: string };
const page = window as unknown as Record<string, unknown>;
const send = (data: object) => parent.postMessage({ s180: 1, ...data }, "*");
/* Deux valeurs sont égales sans tenir compte de l'ordre des clés ; "5" n'est pas 5. */
const canon = (value: unknown): string => {
  if (typeof value === "string") return JSON.stringify(value);
  if (value instanceof Map || value instanceof Set || value instanceof Error || value instanceof Element) return show(value);
  try {
    return JSON.stringify(value, (_, one) => {
      if (typeof one === "number" && Number.isNaN(one)) return "NaN";
      if (typeof one === "function" || typeof one === "bigint") return String(one);
      return one && typeof one === "object" && !Array.isArray(one) ? Object.fromEntries(Object.entries(one).sort(([x], [y]) => (x < y ? -1 : 1))) : one;
    }) ?? String(value);
  } catch {
    return String(value);
  }
};
const show = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (value instanceof Element) return value.outerHTML.slice(0, 300);
  if (value instanceof Map || value instanceof Set) return `${value.constructor.name}(${value.size}) ${show([...value])}`;
  try {
    return JSON.stringify(value, (_, one) => (typeof one === "function" ? `[Function: ${one.name || "anonyme"}]` : typeof one === "bigint" ? `${one}n` : one)) ?? String(value);
  } catch {
    return String(value);
  }
};
const said: string[] = [];
const say = (kind: "log" | "error", args: unknown[]) => {
  const text = args.map(show).join(" ").slice(0, 2000);
  if (kind === "log" || kind === "error") said.push(text);
  send({ kind, text });
};
for (const name of ["log", "info", "debug", "warn", "error"] as const) console[name] = (...args: unknown[]) => say(name === "error" ? "error" : "log", args);
console.table = (value: unknown) => say("log", [value]);
addEventListener("error", (event) => {
  say("error", [event.error ?? event.message]);
  send({ kind: "casse" });
});
addEventListener("unhandledrejection", (event) => say("error", [event.reason]));

/* Appelé à chaque tour de boucle : au-delà de deux secondes sans rendre la main,
   la boucle ne finira pas. */
let since = 0;
let turns = 0;
page.__tour = () => {
  if (since === 0) {
    since = performance.now();
    setTimeout(() => { since = 0; });
  }
  turns += 1;
  if (turns % 500 === 0 && performance.now() - since > 2000) throw new Error("Cette boucle ne s'arrête jamais : vérifie sa condition.");
};

/* Un formulaire laissé libre quitterait la page de l'exercice. */
addEventListener("submit", (event) => event.preventDefault());

/* Un cadre isolé n'a pas le droit de prendre le curseur : on retient qui l'a demandé. */
let cursor: Element | null = null;
const point = (element: Element) => { cursor = element; };
const realFocus = HTMLElement.prototype.focus;
HTMLElement.prototype.focus = function focus(options) {
  point(this);
  realFocus.call(this, options);
};
addEventListener("focusin", (event) => point(event.target as Element));
Object.defineProperty(document, "activeElement", { get: () => (cursor?.isConnected ? cursor : document.body) });

/* Sans adresse, le navigateur refuse localStorage : en voici un, en mémoire. */
class Store {
  private readonly all = new Map<string, string>();
  get length() { return this.all.size; }
  getItem(key: string) { return this.all.get(String(key)) ?? null; }
  setItem(key: string, value: unknown) { this.all.set(String(key), String(value)); }
  removeItem(key: string) { this.all.delete(String(key)); }
  clear() { this.all.clear(); }
  key(at: number) { return [...this.all.keys()][at] ?? null; }
}
for (const name of ["localStorage", "sessionStorage"]) Object.defineProperty(window, name, { value: new Store(), configurable: true });

/** Répond à `fetch` à la place d'Internet : `{ "GET /api/x": valeur | fonction }`. */
function serveur(routes: Record<string, unknown>) {
  const calls: { method: string; url: string; body: unknown; headers: Record<string, string> }[] = [];
  window.fetch = async (input, init = {}) => {
    init.signal?.throwIfAborted();
    const url = String(input);
    const method = (init.method ?? "GET").toUpperCase();
    const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    calls.push({ method, url, body, headers });
    await new Promise((done, fail) => {
      const wait = setTimeout(done, 15);
      init.signal?.addEventListener("abort", () => { clearTimeout(wait); fail(init.signal!.reason); });
    });
    const key = [`${method} ${url}`, `${method} ${url.split("?")[0]}`].find((one) => one in routes);
    if (!key) return new Response(JSON.stringify({ erreur: "introuvable" }), { status: 404 });
    const answer = routes[key];
    const value = typeof answer === "function" ? await answer({ url, body, headers }) : answer;
    if (value instanceof Error) throw new TypeError("Failed to fetch");
    if (value instanceof Response) return value;
    return new Response(JSON.stringify(value), { status: 200, headers: { "content-type": "application/json" } });
  };
  return calls;
}
serveur({});

const MODULES: Record<string, unknown> = {
  react: React,
  "react-dom": ReactDOM,
  "react-dom/client": ReactDOMClient,
  "react-router-dom": router,
  "react-router": router,
  express: Object.assign(express, { default: express }),
  mongodb,
  jsonwebtoken: { ...jsonwebtoken, default: jsonwebtoken },
  crypto: { ...nodeCrypto, default: nodeCrypto },
};
page.require = (name: string) => {
  const found = MODULES[name.replace(/^node:/, "")];
  if (!found) throw new Error(`Cannot find module '${name}'`);
  return found;
};
page.process = { env: { NODE_ENV: "test" }, argv: ["node", "exercice.js"], exit: () => undefined, on: () => undefined };
page.Buffer = Buffer;
/* Absent hors HTTPS, donc en développement sur le réseau local. */
if (!globalThis.crypto.randomUUID) Object.defineProperty(globalThis.crypto, "randomUUID", { value: nodeCrypto.randomUUID });
page.React = React;

/* ── Ce dont les corrections se servent ─────────────────────────────── */
class Raté extends Error {}
const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms));
const root = () => document.getElementById("racine") ?? document.body.appendChild(Object.assign(document.createElement("div"), { id: "racine" }));
let mounted: ReactDOMClient.Root | null = null;
const tools = {
  ok(value: unknown, hint = "la condition n’est pas remplie") {
    if (!value) throw new Raté(hint);
  },
  egal(got: unknown, want: unknown, hint = "") {
    if (canon(got) === canon(want)) return;
    const [a, b] = [show(got), show(want)];
    const kind = (value: unknown) => (a === b ? ` (${typeof value === "string" ? "un texte" : typeof value === "number" ? "un nombre" : typeof value})` : "");
    throw new Raté(`${hint ? `${hint} : ` : ""}attendu ${b}${kind(want)}, reçu ${a}${kind(got)}`);
  },
  async leve(run: () => unknown, hint = "une erreur était attendue") {
    let problem: unknown;
    try { await run(); } catch (error) { problem = error ?? true; }
    if (!problem) throw new Raté(hint);
    return problem;
  },
  async monte(element: React.ReactNode, start = "/") {
    page.__depart = start;
    mounted?.unmount();
    mounted = ReactDOMClient.createRoot(root());
    const now = mounted;
    ReactDOM.flushSync(() => now.render(element));
    await wait(30);
    return root();
  },
  demonte: async () => { mounted?.unmount(); mounted = null; await wait(10); },
  $: (selector: string) => document.querySelector(selector),
  $$: (selector: string) => [...document.querySelectorAll(selector)],
  texte: () => (document.getElementById("racine") ?? document.body).textContent ?? "",
  bouton(name: string | RegExp) {
    const found = [...document.querySelectorAll<HTMLElement>("button, a, [role=button], input[type=submit]")].find((one) => {
      const label = one.getAttribute("aria-label") ?? one.textContent ?? "";
      return typeof name === "string" ? label.trim().toLowerCase().includes(name.toLowerCase()) : name.test(label);
    });
    if (!found) throw new Raté(`le bouton « ${name} » est introuvable`);
    return found;
  },
  async clic(target: Element | string | null) {
    const one = typeof target === "string" ? document.querySelector(target) : target;
    if (!one) throw new Raté(`l’élément ${target} est introuvable`);
    (one as HTMLElement).click();
    await wait(30);
  },
  async ecris(target: Element | string | null, value: string) {
    const one = (typeof target === "string" ? document.querySelector(target) : target) as HTMLInputElement | null;
    if (!one) throw new Raté(`le champ ${target} est introuvable`);
    const kind = one instanceof HTMLTextAreaElement ? HTMLTextAreaElement : one instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(kind.prototype, "value")!.set!.call(one, value);
    one.dispatchEvent(new Event("input", { bubbles: true }));
    one.dispatchEvent(new Event("change", { bubbles: true }));
    await wait(20);
  },
  async envoie(selector = "form") {
    const form = document.querySelector<HTMLFormElement>(selector);
    if (!form) throw new Raté("le formulaire est introuvable");
    form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }));
    await wait(40);
  },
  async attends(check: () => unknown, hint = "rien n’a changé à l’écran") {
    for (let i = 0; i < 40; i += 1) {
      if (check()) return;
      await wait(25);
    }
    throw new Raté(hint);
  },
  style: (target: Element | string, name: string) => {
    const one = typeof target === "string" ? document.querySelector(target) : target;
    if (!one) throw new Raté(`l’élément ${target} est introuvable`);
    return getComputedStyle(one).getPropertyValue(name);
  },
  /** Les règles écrites dans la page, media queries comprises. */
  regles: () => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join("\n"),
  pause: wait,
  dit: () => said.join("\n"),
  serveur,
  requete,
  bdd: (name?: string) => new mongodb.MongoClient().db(name),
};
Object.assign(page, tools, { __outils: tools });

/** Joue le code, puis chaque vérification, et rend compte. */
page.__joue = async (run: (test: (name: string, check: () => unknown) => void) => unknown) => {
  const checks: { nom: string; check: () => unknown }[] = [];
  try {
    await run((nom, check) => void checks.push({ nom, check }));
  } catch (error) {
    say("error", [error]);
    send({ kind: "casse" });
    return;
  }
  const results: Result[] = [];
  for (const { nom, check } of checks) {
    try {
      await Promise.race([check(), wait(4000).then(() => { throw new Raté("trop long : une promesse ne se termine pas"); })]);
      results.push({ nom, ok: true });
    } catch (error) {
      results.push({ nom, ok: false, dit: error instanceof Raté ? error.message : show(error) });
    }
  }
  send({ kind: "fini", results });
};
