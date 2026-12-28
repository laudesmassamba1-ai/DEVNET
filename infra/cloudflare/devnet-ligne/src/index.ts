/**
 * devnet-ligne — prévenir au lieu d'attendre qu'on demande.
 *
 *   GET  /ligne?t=<billet>   ouvre la connexion d'un appareil
 *   POST /pousse             l'application annonce « ça a bougé » (signé)
 *   GET  /sante              le service répond
 *
 * Tout passe par un seul objet. Il s'endort entre deux messages : les
 * connexions restent ouvertes sans rien coûter.
 */
import { DurableObject } from "cloudflare:workers";
import { readTicket, signedByApp } from "./seal";

interface Env {
  HUB: DurableObjectNamespace<Hub>;
  LIVE_LINE_SECRET?: string;
  ORIGINS?: string;
}
interface Seat { u: string; at: number }
interface Push { t: string; all?: boolean; to?: string[] }

const WORDS = new Set(["message", "fil", "projet", "cloche", "appel"]);
/** Un membre a rarement plus de six appareils ouverts : le plus ancien cède sa place. */
const SEATS = 6;
const SEAT_MS = 12 * 3_600_000;
const ROOM = /^[\w:|-]{1,120}$/;
const TYPING_GAP_MS = 400;

export class Hub extends DurableObject<Env> {
  private readonly lastTyped = new WeakMap<WebSocket, number>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Le réseau coupe les lignes muettes : cette réponse part sans réveiller l'objet.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  override async fetch(request: Request): Promise<Response> {
    const user = request.headers.get("x-ligne-membre");
    if (!user) return new Response(null, { status: 400 });
    // L'ordre rendu par le service n'est pas celui des arrivées.
    const since = (socket: WebSocket) => (socket.deserializeAttachment() as Seat | null)?.at ?? 0;
    const seats = this.ctx.getWebSockets(user).sort((one, two) => since(one) - since(two));
    for (const old of seats.slice(0, Math.max(0, seats.length - SEATS + 1))) this.end(old, 4000);
    const { 0: device, 1: here } = new WebSocketPair();
    this.ctx.acceptWebSocket(here, [user]);
    here.serializeAttachment({ u: user, at: Date.now() } satisfies Seat);
    return new Response(null, { status: 101, webSocket: device });
  }

  push(calls: Push[]): number {
    let told = 0;
    for (const { t, all, to } of calls) {
      const text = JSON.stringify({ t });
      const seats = all ? this.ctx.getWebSockets() : (to ?? []).flatMap((user) => this.ctx.getWebSockets(user));
      for (const seat of seats) told += this.say(seat, text) ? 1 : 0;
    }
    return told;
  }

  override webSocketMessage(from: WebSocket, data: string | ArrayBuffer): void {
    if (typeof data !== "string" || data.length > 4_000) return from.close(4001, "message refusé");
    const seat = from.deserializeAttachment() as Seat | null;
    if (!seat) return;
    let said: { t?: unknown; r?: unknown; to?: unknown; on?: unknown };
    try {
      said = JSON.parse(data);
    } catch {
      return;
    }
    if (said.t !== "frappe" || typeof said.r !== "string" || !ROOM.test(said.r) || !Array.isArray(said.to)) return;
    const now = Date.now();
    // « A cessé d'écrire » passe toujours ; « écrit » est espacé.
    if (said.on === true) {
      if (now - (this.lastTyped.get(from) ?? 0) < TYPING_GAP_MS) return;
      this.lastTyped.set(from, now);
    }
    // `de` vient du billet : personne ne peut écrire au nom d'un autre.
    const text = JSON.stringify({ t: "frappe", r: said.r, de: seat.u, on: said.on === true });
    const people = new Set(said.to.filter((id): id is string => typeof id === "string" && id !== seat.u).slice(0, 50));
    for (const id of people) for (const one of this.ctx.getWebSockets(id)) this.say(one, text);
  }

  override webSocketClose(socket: WebSocket, code: number): void {
    try {
      socket.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {
      /* déjà fermée */
    }
  }

  /** Prévenir avant de fermer : l'appareil n'attend pas la fin de la poignée de main. */
  private end(socket: WebSocket, code: number): void {
    try {
      socket.send('{"t":"fin"}');
      socket.close(code);
    } catch {
      /* déjà fermée */
    }
  }

  private say(socket: WebSocket, text: string): boolean {
    try {
      const seat = socket.deserializeAttachment() as Seat | null;
      if (!seat || Date.now() - seat.at > SEAT_MS) {
        // L'appareil revient avec un billet neuf, donc une session vérifiée.
        this.end(socket, 4002);
        return false;
      }
      socket.send(text);
      return true;
    } catch {
      return false;
    }
  }
}

const readPush = (body: string): Push[] | null => {
  try {
    const calls = JSON.parse(body) as Push[];
    const fits = Array.isArray(calls) && calls.length <= 50 && calls.every((one) =>
      WORDS.has(one?.t) && (one.all === true || (Array.isArray(one.to) && one.to.length <= 1_000 && one.to.every((id) => typeof id === "string"))));
    return fits ? calls : null;
  } catch {
    return null;
  }
};

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/sante") return Response.json({ service: "devnet-ligne", ok: true, pret: Boolean(env.LIVE_LINE_SECRET) });
    const secret = env.LIVE_LINE_SECRET?.trim();
    if (!secret) return new Response("non configuré", { status: 503 });
    const hub = () => env.HUB.get(env.HUB.idFromName("devnet"), { locationHint: "weur" });

    if (url.pathname === "/ligne" && request.headers.get("upgrade")?.toLowerCase() === "websocket") {
      const origin = request.headers.get("origin");
      const allowed = (env.ORIGINS ?? "").split(",").map((one) => one.trim());
      if (origin && !allowed.includes(origin)) return new Response("origine refusée", { status: 403 });
      const user = await readTicket(secret, url.searchParams.get("t"));
      if (!user) return new Response("billet refusé", { status: 401 });
      const headers = new Headers(request.headers);
      headers.set("x-ligne-membre", user);
      return hub().fetch(new Request("https://hub/ligne", { headers }));
    }
    if (url.pathname === "/pousse" && request.method === "POST") {
      const body = await request.text();
      if (body.length > 200_000 || !(await signedByApp(secret, request.headers, body))) return new Response("signature refusée", { status: 401 });
      const calls = readPush(body);
      if (!calls) return new Response("annonce illisible", { status: 400 });
      return Response.json({ told: await hub().push(calls) });
    }
    return new Response("introuvable", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
