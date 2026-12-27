/** Ce que l'écran demande : ouvrir un examen, le rendre, recevoir un certificat. */
import { api } from "@/lib/api/client";
import { isDemoMode } from "@/lib/backend";
import { cleanName, type Certificate, type Graded, type Opened } from "@/lib/cours/examens/regles";

export type Refusal = "session" | "early" | "tired" | "slow" | "closed" | "name" | "down";
type Answer<T> = { ok: true; value: T } | { ok: false; why: Refusal };

async function ask<T>(body: object): Promise<Answer<T>> {
  try {
    const response = await fetch("/api/shift180/examen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const value = (await response.json().catch(() => null)) as (T & { kind?: string }) | null;
    if (response.ok && value) return { ok: true, value };
    const known = ["session", "early", "tired", "slow", "closed", "name"];
    return { ok: false, why: known.includes(value?.kind ?? "") ? (value!.kind as Refusal) : "down" };
  } catch {
    return { ok: false, why: "down" };
  }
}

export const openExam = (exam: number) => ask<Opened>({ action: "ouvrir", exam });
export const handIn = (attempt: string, answers: Record<string, number>) => ask<Graded & { late?: boolean }>({ action: "rendre", attempt, answers });

/** En démonstration, le certificat reste sur l'appareil et se dit sans valeur. */
export async function issue(me: string, exam: number, name: string, percent: number): Promise<Answer<Certificate>> {
  if (!isDemoMode()) return ask<Certificate>({ action: "delivrer", exam, name });
  const clean = cleanName(name);
  if (!clean) return { ok: false, why: "name" };
  const kept = (await fetchCertificates(me)).find((one) => one.exam === exam);
  if (kept) return { ok: true, value: kept };
  const row = { user_id: me, exam, code: `DEMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, name: clean, score: percent, issued_at: new Date().toISOString() };
  const { error } = await api.from("shift180_certificates").insert(row);
  return error ? { ok: false, why: "down" } : { ok: true, value: { ...row, demo: true } };
}

export async function fetchCertificates(me: string): Promise<Certificate[]> {
  const { data } = await api.from("shift180_certificates").select("code, exam, name, score, issued_at").eq("user_id", me).order("exam", { ascending: true });
  return ((data ?? []) as Certificate[]).map((one) => ({ ...one, demo: one.code.startsWith("DEMO-") }));
}

/** La meilleure note réussie, pour qui a quitté la page avant de donner son nom. */
export async function fetchPassed(me: string, exam: number): Promise<number | null> {
  const { data } = await api.from("shift180_exams").select("score, total, passed").eq("user_id", me).eq("exam", exam);
  const good = ((data ?? []) as { score: number; total: number; passed: boolean }[]).filter((one) => one.passed);
  return good.length ? Math.max(...good.map((one) => Math.round((100 * one.score) / one.total))) : null;
}

/** En démonstration seulement : le serveur garde lui-même les vraies copies. */
export async function keepDemoExam(me: string, exam: number, graded: Graded): Promise<void> {
  if (!isDemoMode()) return;
  await api.from("shift180_exams").insert({ user_id: me, exam, score: graded.score, total: graded.total, passed: graded.passed, finished_at: new Date().toISOString() });
}
