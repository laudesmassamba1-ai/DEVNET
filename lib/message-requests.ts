/** Demandes de message, côté navigateur. */
import { usingDemoData } from "@/lib/api/client";
import type { UserLite } from "@/lib/types";

export const REQUEST_MAX = 500;
export type MessageRequest = { id: string; text: string; created_at: string; person: UserLite };
export type Standing = "ouvert" | "envoyee" | "recue" | "aucune";

const URL_BASE = "/api/messages/demandes";

async function ask<T>(method: string, query: string, body?: unknown): Promise<{ data: T | null; error: string | null }> {
  try {
    const response = await fetch(`${URL_BASE}${query}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
    return response.ok ? { data, error: null } : { data: null, error: data?.error ?? "Ça n’a pas marché, réessaie." };
  } catch {
    return { data: null, error: "Pas de réseau. Réessaie dans un instant." };
  }
}

export async function fetchMessageRequests(): Promise<MessageRequest[]> {
  if (usingDemoData()) return [];
  return (await ask<{ received: MessageRequest[] }>("GET", "")).data?.received ?? [];
}
/** `null` quand on ne peut pas savoir (hors ligne, démonstration). */
export async function fetchStanding(other: string): Promise<Standing | null> {
  if (usingDemoData()) return null;
  return (await ask<{ standing: Standing }>("GET", `?avec=${encodeURIComponent(other)}`)).data?.standing ?? null;
}
export const sendMessageRequest = async (to: string, text: string): Promise<string | null> => (await ask("POST", "", { to, text })).error;
export const answerMessageRequest = (id: string, accept: boolean) => ask<{ conversation: string | null }>("PATCH", "", { id, accept });
